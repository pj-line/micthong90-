"""Track processing pipeline: YouTube audio → AI stems → karaoke metadata."""
from __future__ import annotations

import json
import math
import os
import queue
import re
import shutil
import subprocess
import threading
import time
import traceback
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

import numpy as np
import soundfile as sf
import yt_dlp

from .captions import (
    clean_youtube_title,
    fetch_youtube_lyrics,
    parse_user_lyrics,
)
from .config import (
    DATA_DIR,
    DEMO_ID,
    DEMO_SEED_DIR,
    DEMUCS_MODEL,
    FFMPEG,
    LIBRARY_DIR,
    STEMS,
    TMP_DIR,
)
from .config import find_ffmpeg

VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
TRACK_ID_RE = re.compile(r"^[A-Za-z0-9_-]{1,24}$")
YOUTUBE_HOSTS = {
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "music.youtube.com",
    "youtu.be",
    "www.youtu.be",
    "youtube-nocookie.com",
    "www.youtube-nocookie.com",
}

WORKER: "Worker | None" = None
_JOBS_LOCK = threading.RLock()


# ---------------------------------------------------------------------------
# YouTube helpers
# ---------------------------------------------------------------------------

def canonical_video_id(value: str) -> str | None:
    """Return an 11-char YouTube id if value is a valid YouTube video URL."""
    try:
        parsed = urlparse(value.strip())
    except Exception:
        return None
    host = (parsed.hostname or "").lower()
    if host not in YOUTUBE_HOSTS:
        return None
    candidate: str | None = None
    if host.endswith("youtu.be"):
        candidate = parsed.path.strip("/").split("/")[0] if parsed.path.strip("/") else None
    else:
        query_id = parse_qs(parsed.query).get("v", [None])[0]
        if query_id:
            candidate = query_id
        else:
            parts = [part for part in parsed.path.split("/") if part]
            if len(parts) >= 2 and parts[0] in {"shorts", "embed", "live", "v"}:
                candidate = parts[1]
    if candidate and VIDEO_ID_RE.match(candidate):
        return candidate
    return None


def looks_like_url(value: str) -> bool:
    text = value.strip().lower()
    return text.startswith("http://") or text.startswith("https://") or "youtube.com" in text or "youtu.be" in text


def _ydl_base_options() -> dict[str, Any]:
    options: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "socket_timeout": 30,
        "retries": 4,
        "fragment_retries": 4,
        "ignoreerrors": False,
        "nocheckcertificate": True,
        "http_headers": {
            "Accept-Language": "th-TH,th;q=0.9,en;q=0.8",
        },
    }
    cookies = os.environ.get("YTDLP_COOKIES", "").strip()
    if cookies and Path(cookies).exists():
        options["cookiefile"] = cookies
    proxy = os.environ.get("YTDLP_PROXY", "").strip()
    if proxy:
        options["proxy"] = proxy
    return options


def _thumbnail_for(video_id: str) -> str:
    return f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"


def _result_from_entry(entry: dict[str, Any]) -> dict[str, Any] | None:
    video_id = entry.get("id")
    if not isinstance(video_id, str) or not VIDEO_ID_RE.match(video_id):
        return None
    duration = entry.get("duration")
    if isinstance(duration, (int, float)):
        if duration < 35 or duration > 20 * 60:
            return None
    title = str(entry.get("title") or "YouTube video")
    channel = str(entry.get("channel") or entry.get("uploader") or entry.get("creator") or "YouTube")
    return {
        "id": video_id,
        "title": title,
        "displayTitle": clean_youtube_title(title),
        "channel": channel,
        "duration": float(duration) if isinstance(duration, (int, float)) else 0,
        "thumbnail": _thumbnail_for(video_id),
        "url": f"https://www.youtube.com/watch?v={video_id}",
    }


def _format_error(error: Exception) -> tuple[str, str]:
    raw = str(error) or error.__class__.__name__
    raw = re.sub(r"\x1b\[[0-9;]*m", "", raw)
    raw = re.sub(r"^ERROR:\s*", "", raw).strip()
    detail = raw[:500]
    lowered = raw.lower()
    if "sign in to confirm" in lowered or "not a bot" in lowered:
        message = "YouTube ปฏิเสธคำขอจากเครือข่ายนี้ (bot check) — ลองใหม่ภายหลัง หรือตั้งค่า YTDLP_COOKIES เป็นไฟล์คุกกี้ YouTube"
    elif "429" in lowered or "too many requests" in lowered:
        message = "YouTube จำกัดจำนวนคำขอชั่วคราว กรุณารอสักครู่แล้วลองอีกครั้ง"
    elif "403" in lowered or "forbidden" in lowered:
        message = "YouTube ปฏิเสธการดาวน์โหลดเสียง (403 Forbidden) — วิดีโอนี้อาจถูกจำกัดสิทธิ์ ลองเลือกคลิปอื่น หรือตั้งค่า YTDLP_COOKIES เป็นไฟล์คุกกี้ YouTube"
    elif "private" in lowered:
        message = "วิดีโอนี้เป็นแบบส่วนตัว ไม่สามารถนำมาใช้ได้"
    elif "unavailable" in lowered or "removed" in lowered:
        message = "ไม่พบวิดีโอนี้บน YouTube (อาจถูกลบหรือถูกจำกัดประเทศ)"
    elif "age" in lowered and "restrict" in lowered:
        message = "วิดีโอนี้มีข้อจำกัดด้านอายุ ต้องใช้ไฟล์คุกกี้ (YTDLP_COOKIES) จึงจะเข้าถึงได้"
    elif "drm" in lowered or "protected" in lowered:
        message = "วิดีโอนี้มีการป้องกัน DRM ไม่สามารถประมวลผลได้"
    else:
        message = "ดึงข้อมูลจาก YouTube ไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"
    return message, detail


def _extract_info(url: str) -> dict[str, Any]:
    options = _ydl_base_options()
    options.update({"skip_download": True, "extract_flat": False})
    with yt_dlp.YoutubeDL(options) as ydl:
        info = ydl.extract_info(url, download=False)
    if not isinstance(info, dict):
        raise RuntimeError("YouTube ไม่ส่งข้อมูลวิดีโอกลับมา")
    if info.get("_type") in {"playlist", "multi_video"}:
        entries = info.get("entries") or []
        for entry in entries:
            if isinstance(entry, dict):
                info = entry
                break
    return info


def search_youtube(query: str, limit: int = 12) -> list[dict[str, Any]]:
    """Search YouTube or resolve a pasted URL to a single result."""
    query = (query or "").strip()
    if not query:
        raise ValueError("กรุณาพิมพ์ชื่อเพลงหรือวางลิงก์ YouTube")
    if len(query) > 300:
        raise ValueError("คำค้นหายาวเกินไป")

    if looks_like_url(query):
        video_id = canonical_video_id(query)
        if not video_id:
            raise ValueError("ลิงก์ YouTube ไม่ถูกต้อง หรือเป็นลิงก์ช่อง/เพลย์ลิสต์")
        url = f"https://www.youtube.com/watch?v={video_id}"
        info = _extract_info(url)
        if info.get("is_live"):
            raise ValueError("ไม่รองรับไลฟ์สด กรุณาเลือกวิดีโอที่บันทึกไว้")
        entry = _result_from_entry(
            {
                "id": video_id,
                "title": info.get("title"),
                "channel": info.get("channel") or info.get("uploader"),
                "duration": info.get("duration"),
            }
        )
        if not entry:
            raise ValueError("วิดีโอนี้สั้นหรือยาวเกินไปสำหรับคาราโอเกะ")
        return [entry]

    limit = max(1, min(int(limit), 20))
    options = _ydl_base_options()
    options.update(
        {
            "skip_download": True,
            "extract_flat": True,
            "playlistend": max(limit * 2, 16),
        }
    )
    with yt_dlp.YoutubeDL(options) as ydl:
        data = ydl.extract_info(f"ytsearch{max(limit * 2, 16)}:{query}", download=False)
    entries = (data or {}).get("entries") or []
    results: list[dict[str, Any]] = []
    seen: set[str] = set()
    for entry in entries:
        if not isinstance(entry, dict):
            continue
        result = _result_from_entry(entry)
        if result and result["id"] not in seen:
            seen.add(result["id"])
            results.append(result)
        if len(results) >= limit:
            break
    if not results:
        raise LookupError("ไม่พบเพลงที่ค้นหา ลองเปลี่ยนคำค้นหรือวางลิงก์ YouTube โดยตรง")
    return results


# ---------------------------------------------------------------------------
# Jobs
# ---------------------------------------------------------------------------

STEP_LABELS = {
    "queued": "รอคิวประมวลผล",
    "fetching": "กำลังดึงข้อมูลจาก YouTube",
    "downloading": "กำลังดาวน์โหลดเสียงต้นฉบับ",
    "lyrics": "กำลังค้นหาเนื้อร้อง",
    "model": "กำลังโหลดโมเดล AI",
    "separating": "กำลังแยกเสียงร้องและเครื่องดนตรี",
    "encoding": "กำลังแปลงไฟล์เสียงและวิเคราะห์จังหวะ",
    "finalizing": "กำลังจัดเตรียมเวทีคาราโอเกะ",
    "done": "พร้อมร้องแล้ว!",
    "failed": "ประมวลผลไม่สำเร็จ",
}


@dataclass
class Job:
    id: str
    url: str
    status: str = "queued"
    step: str = "queued"
    progress: int = 2
    error: str | None = None
    detail: str | None = None
    title: str | None = None
    artist: str | None = None
    thumbnail: str | None = None
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)
    track: dict[str, Any] | None = None
    started_at: float | None = None
    finished_at: float | None = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "status": self.status,
            "step": self.step,
            "stepLabel": STEP_LABELS.get(self.step, self.step),
            "progress": int(self.progress),
            "message": STEP_LABELS.get(self.step, self.step),
            "error": self.error,
            "detail": self.detail,
            "title": self.title,
            "artist": self.artist,
            "thumbnail": self.thumbnail,
            "createdAt": self.created_at,
            "track": self.track,
        }


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _clean_text(value: Any, fallback: str = "") -> str:
    text = str(value or "").strip()
    return text or fallback


def _track_dir(track_id: str) -> Path:
    if not TRACK_ID_RE.match(track_id):
        raise ValueError("รหัสเพลงไม่ถูกต้อง")
    target = (LIBRARY_DIR / track_id).resolve()
    if LIBRARY_DIR.resolve() not in target.parents:
        raise ValueError("รหัสเพลงไม่ถูกต้อง")
    return target


def load_track_meta(track_id: str) -> dict[str, Any] | None:
    try:
        directory = _track_dir(track_id)
    except ValueError:
        return None
    meta_path = directory / "meta.json"
    if not meta_path.exists():
        return None
    try:
        data = json.loads(meta_path.read_text(encoding="utf-8"))
    except Exception:
        return None
    if not isinstance(data, dict):
        return None
    if not all((directory / "stems" / f"{stem}.mp3").exists() for stem in STEMS):
        return None
    return data


def list_library() -> list[dict[str, Any]]:
    tracks: list[dict[str, Any]] = []
    if not LIBRARY_DIR.exists():
        return tracks
    for directory in LIBRARY_DIR.iterdir():
        if not directory.is_dir():
            continue
        meta = load_track_meta(directory.name)
        if meta:
            tracks.append(meta)
    tracks.sort(key=lambda item: float(item.get("createdAt") or 0), reverse=True)
    return tracks


def seed_demo() -> dict[str, Any] | None:
    """Refresh the bundled demo track from backend/seed/demo into the library."""
    seed_meta = DEMO_SEED_DIR / "meta.json"
    if not seed_meta.exists():
        return None
    target = LIBRARY_DIR / DEMO_ID
    staging = TMP_DIR / f"demo-seed-{int(time.time() * 1000)}"
    try:
        shutil.copytree(DEMO_SEED_DIR, staging)
        if target.exists():
            shutil.rmtree(target)
        staging.rename(target)
        return load_track_meta(DEMO_ID)
    except Exception:
        shutil.rmtree(staging, ignore_errors=True)
        return load_track_meta(DEMO_ID)


def _run_ffmpeg(args: list[str], timeout: int = 300) -> None:
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        raise RuntimeError("ไม่พบ FFmpeg — กรุณารันสคริปต์ setup หรือติดตั้ง FFmpeg ในเครื่อง/เซิร์ฟเวอร์")
    command = [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", *args]
    result = subprocess.run(command, capture_output=True, text=True, timeout=timeout)
    if result.returncode != 0:
        tail = (result.stderr or result.stdout or "").strip()[-600:]
        raise RuntimeError(f"FFmpeg ทำงานไม่สำเร็จ: {tail}")


def _download_audio(url: str, workdir: Path, video_id: str, job: Job) -> Path:
    options = _ydl_base_options()
    options.update(
        {
            "format": "bestaudio[ext=m4a]/bestaudio/best",
            "outtmpl": str(workdir / "raw.%(ext)s"),
            "overwrites": True,
            "writethumbnail": False,
            "progress_hooks": [],
        }
    )

    def hook(status: dict[str, Any]) -> None:
        if status.get("status") == "downloading":
            total = status.get("total_bytes") or status.get("total_bytes_estimate") or 0
            downloaded = status.get("downloaded_bytes") or 0
            if total:
                fraction = min(1.0, max(0.0, downloaded / total))
                _set_job(job, progress=int(16 + fraction * 18), step="downloading")

    options["progress_hooks"] = [hook]
    with yt_dlp.YoutubeDL(options) as ydl:
        ydl.download([url])
    files = [path for path in workdir.glob("raw.*") if path.is_file()]
    if not files:
        raise RuntimeError("ดาวน์โหลดไฟล์เสียงจาก YouTube ไม่สำเร็จ")
    return max(files, key=lambda path: path.stat().st_size)


def _analyze_energy(wave: np.ndarray, sample_rate: int, rate: int = 4) -> np.ndarray:
    """RMS envelope (4 samples/sec) used for the mixer VU meters."""
    mono = wave.mean(axis=0)
    window = max(1, int(sample_rate / rate))
    count = int(math.ceil(len(mono) / window))
    energies = np.zeros(count, dtype=np.float32)
    for index in range(count):
        chunk = mono[index * window : (index + 1) * window]
        if len(chunk):
            energies[index] = float(np.sqrt(np.mean(np.square(chunk, dtype=np.float64))))
    return energies


def _separate_and_encode(
    source_wav: Path,
    workdir: Path,
    out_dir: Path,
    job: Job,
    duration: float,
) -> tuple[dict[str, str], dict[str, list[float]], int]:
    """Run Demucs 6-stem separation and encode every stem as MP3."""
    import torch

    from .separator import get_separator

    _set_job(job, step="model", progress=42, message="กำลังโหลดโมเดลแยกเสียง AI (ครั้งแรกอาจใช้เวลาสักครู่)")

    device = "cuda" if torch.cuda.is_available() else "cpu"
    if os.environ.get("DEMUCS_DEVICE"):
        device = os.environ["DEMUCS_DEVICE"]
    separating_started = {"value": 0.0}

    def callback(payload: dict[str, Any]) -> None:
        state = payload.get("state")
        offset = float(payload.get("segment_offset") or 0)
        length = float(payload.get("audio_length") or 1) or 1.0
        fraction = min(1.0, max(0.0, offset / length))
        if state == "start" and separating_started["value"] == 0.0:
            separating_started["value"] = time.time()
            _set_job(job, step="separating", progress=45)
        # Never let progress hit 95 before the final encoding step.
        progress = 45 + int(min(0.99, fraction) * 48)
        _set_job(job, step="separating", progress=progress)

    separator = get_separator(callback)
    sr = int(separator.samplerate)
    _set_job(job, step="separating", progress=46)

    try:
        _origin, stems = separator.separate_audio_file(source_wav)
    except RuntimeError as error:
        if "out of memory" in str(error).lower() and device == "cuda":
            torch.cuda.empty_cache()
            raise RuntimeError(
                "หน่วยความจำการ์ดจอไม่พอสำหรับแยกเสียงเพลงนี้ — ลองตั้งค่า DEMUCS_DEVICE=cpu หรือใช้การ์ดจอที่มีแรมมากขึ้น"
            ) from error
        raise

    _set_job(job, step="encoding", progress=94)

    stems_dir = out_dir / "stems"
    stems_dir.mkdir(parents=True, exist_ok=True)
    energy_raw: dict[str, np.ndarray] = {}
    for stem in STEMS:
        wave = stems.get(stem)
        if wave is None:
            # The 6-stem model should always provide these; keep a silent fallback.
            wave_np = np.zeros((2, max(1, int(duration * sr))), dtype=np.float32)
        else:
            wave_np = wave.detach().to("cpu", dtype=torch.float32).numpy()
        if wave_np.ndim == 1:
            wave_np = np.stack([wave_np, wave_np])
        energy_raw[stem] = _analyze_energy(wave_np, sr, 4)
        wav_path = stems_dir / f"{stem}.wav"
        clipped = np.clip(wave_np.T, -1.0, 1.0).astype(np.float32)
        sf.write(str(wav_path), clipped, sr, subtype="PCM_16")
        mp3_path = stems_dir / f"{stem}.mp3"
        _run_ffmpeg(
            ["-i", str(wav_path), "-codec:a", "libmp3lame", "-b:a", "160k", "-ar", "44100", str(mp3_path)],
            timeout=180,
        )
        wav_path.unlink(missing_ok=True)

    # Normalise the RMS envelopes across all stems (max -> 1.0) for pretty meters.
    peak = max((float(np.percentile(values, 99.5)) for values in energy_raw.values() if values.size), default=1.0)
    peak = max(peak, 1e-4)
    energy: dict[str, list[float]] = {}
    for stem, values in energy_raw.items():
        normalised = np.clip(values / peak, 0.0, 1.0)
        # A gentle curve makes quiet parts visible without maxing everything.
        normalised = np.sqrt(normalised)
        energy[stem] = [round(float(value), 3) for value in normalised]

    return {stem: f"{stem}.mp3" for stem in STEMS}, energy, sr


def _set_job(job: Job, **changes: Any) -> None:
    with _JOBS_LOCK:
        for key, value in changes.items():
            setattr(job, key, value)
        job.updated_at = time.time()


def _process_track(job: Job) -> None:
    video_id = job.id
    final_dir = _track_dir(video_id)
    workdir = TMP_DIR / f"{video_id}-{int(time.time())}"
    out_dir = workdir / "out"
    try:
        workdir.mkdir(parents=True, exist_ok=True)
        out_dir.mkdir(parents=True, exist_ok=True)
        _set_job(job, status="processing", step="fetching", progress=6, started_at=time.time())

        info = _extract_info(job.url)
        if info.get("is_live"):
            raise ValueError("ไม่รองรับไลฟ์สด กรุณาเลือกวิดีโอที่บันทึกไว้")
        real_id = str(info.get("id") or video_id)
        if real_id != video_id:
            raise ValueError("รหัสวิดีโอ YouTube ไม่ตรงกับลิงก์ที่ส่งมา")
        raw_title = _clean_text(info.get("title"), "เพลงจาก YouTube")
        display_title = clean_youtube_title(raw_title) or raw_title
        artist = _clean_text(info.get("artist") or info.get("channel") or info.get("uploader"), "YouTube")
        _set_job(job, title=display_title, artist=artist, thumbnail=_thumbnail_for(video_id))

        # Lyrics can be fetched while audio downloads; do it first (fast, non-fatal).
        _set_job(job, step="lyrics", progress=12)
        lyrics, lyrics_source, lyrics_language = fetch_youtube_lyrics(info)

        _set_job(job, step="downloading", progress=16, message="กำลังดาวน์โหลดเสียงจาก YouTube")
        raw_audio = _download_audio(job.url, workdir, video_id, job)
        source_wav = workdir / "source.wav"
        _run_ffmpeg(["-i", str(raw_audio), "-ar", "44100", "-ac", "2", "-vn", str(source_wav)], timeout=300)
        raw_audio.unlink(missing_ok=True)
        source_info = sf.info(str(source_wav))
        duration = float(source_info.frames) / float(source_info.samplerate)
        if duration < 20:
            raise ValueError("คลิปนี้สั้นเกินไปสำหรับโหมดคาราโอเกะ")
        if duration > 20 * 60:
            raise ValueError("คลิปนี้ยาวเกิน 20 นาที ไม่เหมาะกับโหมดคาราโอเกะ")

        stem_files, energy, sample_rate = _separate_and_encode(source_wav, workdir, out_dir, job, duration)
        source_wav.unlink(missing_ok=True)

        _set_job(job, step="finalizing", progress=97)
        meta: dict[str, Any] = {
            "id": video_id,
            "source": "youtube",
            "demo": False,
            "title": display_title,
            "rawTitle": raw_title,
            "artist": artist,
            "channel": _clean_text(info.get("channel") or info.get("uploader"), "YouTube"),
            "duration": round(duration, 3),
            "thumbnail": _thumbnail_for(video_id),
            "sourceUrl": f"https://www.youtube.com/watch?v={video_id}",
            "stems": {stem: f"/media/{video_id}/stems/{stem_files[stem]}" for stem in STEMS},
            "energy": energy,
            "energyRate": 4,
            "sampleRate": sample_rate,
            "lyrics": lyrics,
            "lyricsSource": lyrics_source,
            "lyricsLanguage": lyrics_language,
            "hasLyrics": bool(lyrics),
            "createdAt": time.time(),
            "readyAt": now_iso(),
            "model": DEMUCS_MODEL,
        }
        (out_dir / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

        if final_dir.exists():
            shutil.rmtree(final_dir)
        shutil.move(str(out_dir), str(final_dir))
        ready_meta = load_track_meta(video_id)
        if not ready_meta:
            raise RuntimeError("บันทึกไฟล์เพลงไม่ครบถ้วน")
        _set_job(
            job,
            status="ready",
            step="done",
            progress=100,
            error=None,
            detail=None,
            track=ready_meta,
            finished_at=time.time(),
        )
    except Exception as error:
        detail = re.sub(r"\x1b\[[0-9;]*m", "", str(error) or error.__class__.__name__)[:800]
        if isinstance(error, (ValueError, LookupError)):
            message = detail
        elif "FFmpeg" in detail or "FFmpeg" in str(error):
            message = "ประมวลผลเสียงไม่สำเร็จ (FFmpeg)"
        else:
            message, parsed_detail = _format_error(error)
            if message.startswith("ดึงข้อมูลจาก YouTube"):
                message = "ประมวลผลไม่สำเร็จ"
            detail = f"{detail}\n{parsed_detail}".strip()[:900]
        _set_job(job, status="failed", step="failed", error=message, detail=detail, finished_at=time.time())
        traceback.print_exc()
    finally:
        shutil.rmtree(workdir, ignore_errors=True)


class Worker:
    """Single background worker (Demucs is heavy; jobs run one at a time)."""

    def __init__(self) -> None:
        self.queue: "queue.Queue[str]" = queue.Queue()
        self.thread = threading.Thread(target=self._run, name="micthong-worker", daemon=True)
        self.started = False

    def start(self) -> None:
        if not self.started:
            self.started = True
            self.thread.start()

    def enqueue(self, job_id: str) -> None:
        self.start()
        self.queue.put(job_id)

    def _run(self) -> None:
        while True:
            job_id = self.queue.get()
            try:
                with _JOBS_LOCK:
                    job = JOBS.get(job_id)
                if job:
                    _process_track(job)
            except Exception:
                traceback.print_exc()
            finally:
                self.queue.task_done()


JOBS: dict[str, Job] = {}


def start_worker() -> None:
    global WORKER
    if WORKER is None:
        WORKER = Worker()
        WORKER.start()


def get_job(job_id: str) -> Job | None:
    with _JOBS_LOCK:
        return JOBS.get(job_id)


def enqueue_track(url_or_id: str) -> Job:
    """Create or return an existing ready/processing job for a YouTube track."""
    url = url_or_id.strip()
    video_id = canonical_video_id(url)
    if not video_id:
        raise ValueError("ลิงก์ YouTube ไม่ถูกต้อง")
    url = f"https://www.youtube.com/watch?v={video_id}"

    if video_id == DEMO_ID:
        meta = load_track_meta(DEMO_ID)
        if meta:
            return Job(id=DEMO_ID, url=url, status="ready", step="done", progress=100, track=meta)
    existing_meta = load_track_meta(video_id)
    if existing_meta:
        return Job(
            id=video_id,
            url=url,
            status="ready",
            step="done",
            progress=100,
            title=existing_meta.get("title"),
            artist=existing_meta.get("artist"),
            thumbnail=existing_meta.get("thumbnail"),
            track=existing_meta,
        )

    with _JOBS_LOCK:
        existing = JOBS.get(video_id)
        if existing and existing.status in {"queued", "processing"}:
            return existing
        job = Job(id=video_id, url=url)
        JOBS[video_id] = job
    assert WORKER is not None
    WORKER.enqueue(video_id)
    return job


def reset_stale_jobs() -> None:
    """On startup, remove half-written library folders not backed by meta.json."""
    if not LIBRARY_DIR.exists():
        return
    for directory in LIBRARY_DIR.iterdir():
        if directory.is_dir() and directory.name != DEMO_ID and not (directory / "meta.json").exists():
            shutil.rmtree(directory, ignore_errors=True)
    # Clean leftover temp working folders.
    if TMP_DIR.exists():
        for entry in TMP_DIR.iterdir():
            if entry.is_dir():
                shutil.rmtree(entry, ignore_errors=True)
            else:
                try:
                    entry.unlink()
                except OSError:
                    pass


def update_lyrics(track_id: str, text: str) -> dict[str, Any]:
    """Parse user supplied LRC/plain lyrics and persist to meta.json."""
    if track_id == DEMO_ID:
        raise ValueError("ไม่สามารถแก้ไขเนื้อร้องของเพลงเดโมได้")
    meta = load_track_meta(track_id)
    if not meta:
        raise LookupError("ไม่พบเพลงนี้ในห้องเพลง")
    lines, mode = parse_user_lyrics(text, float(meta.get("duration") or 0))
    meta["lyrics"] = lines
    meta["lyricsSource"] = f"user-{mode}"
    meta["lyricsLanguage"] = meta.get("lyricsLanguage") or "th"
    meta["hasLyrics"] = bool(lines)
    meta["lyricsUpdatedAt"] = now_iso()
    meta_path = _track_dir(track_id) / "meta.json"
    temp_path = meta_path.with_suffix(".json.tmp")
    temp_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    temp_path.replace(meta_path)
    return meta


def delete_track(track_id: str) -> None:
    if track_id == DEMO_ID:
        raise ValueError("ไม่สามารถลบเพลงเดโมได้")
    with _JOBS_LOCK:
        job = JOBS.get(track_id)
        if job and job.status in {"queued", "processing"}:
            raise RuntimeError("เพลงนี้กำลังประมวลผลอยู่ ไม่สามารถลบได้")
        directory = _track_dir(track_id)
        if not directory.exists():
            raise LookupError("ไม่พบเพลงนี้ในห้องเพลง")
        shutil.rmtree(directory)
        JOBS.pop(track_id, None)


def format_duration(seconds: float) -> str:
    total = max(0, int(round(seconds)))
    return f"{total // 60}:{total % 60:02d}"
