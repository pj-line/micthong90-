"""Lyric caption helpers: YouTube json3 / VTT, LRC and plain-text import."""
from __future__ import annotations

import html
import json
import re
import time
import urllib.error
import urllib.request
from typing import Any

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0 Safari/537.36"
)

_TAG_RE = re.compile(r"<[^>]+>")
_BRACKET_ONLY_RE = re.compile(r"^[\[(]\s*[^\])]{0,40}\s*[\])]$")
_LRC_RE = re.compile(r"\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]")
_WORD_RE = re.compile(r"\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]")

# Caption annotations such as [เพลง], [เสียงร้องเพลง], (music) or [Applause]. Auto
# captions from YouTube sprinkles these between sung words; they are never lyrics.
_BRACKET_RE = re.compile(r"\[[^\[\]]{0,80}\]|\([^()]{0,80}\)|（[^（）]{0,80}）")
_LEAD_SPEAKER_RE = re.compile(r"^(?:>>|>)\s*")
_NOISE_WORDS = (
    r"เพลง|เสียง(?:ร้อง)?เพลง|เสียงดนตรี|ดนตรี|ร้องเพลง|เสียงหัวเราะ|หัวเราะ|เสียงปรบมือ|ปรบมือ|"
    r"เสียงไอ|ไอ|เสียงถอนหายใจ|ถอนหายใจ|เสียง|music|instrumental|applause|laughter|laughing|"
    r"singing|cheer(?:s|ing)?|sigh|cough|silence|inaudible|noise|bgm|sfx|jingle|melody|background|sound"
)
_NOISE_ANNOTATION_RE = re.compile(
    rf"^(?:{_NOISE_WORDS})(?:[\s/,+&]+(?:{_NOISE_WORDS}))*$",
    re.IGNORECASE,
)

# Auto captions arrive as short word-level chunks, so line breaks are built from
# words (never from the middle of one) within these limits.
AUTO_MAX_CHARS = 34
AUTO_MAX_SECONDS = 10.5
AUTO_MAX_GAP = 3.8


def clean_text(value: str) -> str:
    value = html.unescape(value or "")
    value = _TAG_RE.sub("", value)
    value = value.replace("\u200b", "").replace("\ufeff", "")
    value = re.sub(r"\s+", " ", value).strip()
    value = re.sub(r"^(?:>>|>)\s*", "", value)
    return value.strip()


def _strip_annotations(value: str, *, aggressive: bool) -> str:
    """Remove bracketed sound annotations. `aggressive` also drops (parentheses)."""

    def replace(match: re.Match[str]) -> str:
        token = match.group(0)
        inner = token[1:-1].strip()
        if not inner:
            return ""
        if aggressive or _NOISE_ANNOTATION_RE.match(inner):
            return ""
        return token

    return _BRACKET_RE.sub(replace, value)


def _clean_caption_text(value: str, *, aggressive: bool) -> str:
    """Clean text coming from YouTube captions (not user lyrics)."""
    value = html.unescape(value or "")
    value = _TAG_RE.sub("", value)
    value = value.replace("\u200b", "").replace("\ufeff", "")
    value = _strip_annotations(value, aggressive=aggressive)
    value = re.sub(r"\s+", " ", value).strip()
    value = _LEAD_SPEAKER_RE.sub("", value).strip()
    return value


def _is_noise(text: str) -> bool:
    if not text:
        return True
    lowered = text.lower().strip()
    if _BRACKET_ONLY_RE.match(lowered):
        return True
    if lowered in {"music", "instrumental", "applause", "singing", " cheers", "cheers"}:
        return True
    # Lines that are only punctuation / music notes
    if not re.search(r"[\w\u0E00-\u0E7F]", lowered):
        return True
    return False


def _join_caption(a: str, b: str) -> str:
    if not a:
        return b
    # Thai and other CJK scripts join without a space; Latin words need one.
    if re.search(r"[A-Za-z0-9]$", a) and re.search(r"^[A-Za-z0-9]", b):
        return f"{a} {b}"
    return f"{a}{b}"


def _finish_lines(raw: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Calculate end times from duration and the following cue."""
    raw = sorted(raw, key=lambda item: (item["start"], item.get("order", 0)))
    for index, item in enumerate(raw):
        nxt = raw[index + 1]["start"] if index + 1 < len(raw) else None
        duration = item.get("duration")
        if duration is None or duration <= 0:
            end = nxt if nxt is not None else item["start"] + 4.5
        else:
            end = item["start"] + duration
            if nxt is not None and item["start"] < nxt < end:
                # Auto captions overlap; the next cue owns the screen from its start.
                end = nxt
        if nxt is not None and end > nxt > item["start"]:
            end = nxt
        item["end"] = round(max(end, item["start"] + 0.25), 3)
        item["start"] = round(item["start"], 3)
    # Safety: clamp previous end so cues never overlap after rounding.
    for index in range(len(raw) - 1):
        if raw[index]["end"] > raw[index + 1]["start"] > raw[index]["start"]:
            raw[index]["end"] = round(max(raw[index]["start"] + 0.2, raw[index + 1]["start"] - 0.03), 3)
    return raw


def _auto_words(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Flatten json3 auto-caption events into timed words (tags removed)."""
    words: list[dict[str, Any]] = []
    order = 0
    for event in events:
        start_ms = event.get("tStartMs")
        segs = event.get("segs") or []
        if start_ms is None or not segs:
            continue
        event_start = float(start_ms) / 1000.0
        for seg in segs:
            text = _clean_caption_text(str(seg.get("utf8", "")), aggressive=True)
            if _is_noise(text):
                continue
            offset = seg.get("tOffsetMs")
            start = event_start + (max(0.0, float(offset) / 1000.0) if offset is not None else 0.0)
            start = round(start, 3)
            if words and words[-1]["text"] == text and abs(start - words[-1]["start"]) < 0.08:
                continue
            words.append({"start": start, "text": text, "order": order})
            order += 1
    words.sort(key=lambda item: (item["start"], item["order"]))
    return words


def _group_auto_words(words: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Join timed words into karaoke lines, breaking only between words."""
    lines: list[dict[str, Any]] = []
    current: dict[str, Any] | None = None
    for word in words:
        if current is None:
            current = {"start": word["start"], "last": word["start"], "text": word["text"]}
            continue
        combined = _join_caption(current["text"], word["text"])
        gap = word["start"] - current["last"]
        if (
            gap <= AUTO_MAX_GAP
            and len(combined) <= AUTO_MAX_CHARS
            and (word["start"] - current["start"]) <= AUTO_MAX_SECONDS
        ):
            current["text"] = combined
            current["last"] = word["start"]
        else:
            lines.append(current)
            current = {"start": word["start"], "last": word["start"], "text": word["text"]}
    if current is not None:
        lines.append(current)

    result: list[dict[str, Any]] = []
    for index, line in enumerate(lines):
        natural_end = line["last"] + 2.5
        if index + 1 < len(lines):
            end = min(lines[index + 1]["start"], natural_end)
        else:
            end = natural_end
        end = max(end, line["start"] + 0.3)
        result.append({"start": round(line["start"], 3), "end": round(end, 3), "text": line["text"]})
    return result


def parse_json3(payload: str | bytes | dict[str, Any]) -> tuple[list[dict[str, Any]], bool]:
    """Parse YouTube's json3 caption format.

    Returns (lines, was_auto_generated). Auto captions are word-level chunks with
    inline sound tags ([เพลง], [เสียงร้องเพลง], ...), so they are cleaned and
    grouped into lines at word boundaries. Manual captions keep YouTube's cues.
    """
    if isinstance(payload, (str, bytes)):
        data = json.loads(payload)
    else:
        data = payload
    events = data.get("events") or []
    is_auto = any("acAsrConf" in seg for event in events for seg in (event.get("segs") or []))
    if is_auto:
        return _group_auto_words(_auto_words(events)), True

    raw: list[dict[str, Any]] = []
    order = 0
    for event in events:
        segs = event.get("segs") or []
        text = _clean_caption_text("".join(str(seg.get("utf8", "")) for seg in segs), aggressive=False)
        if _is_noise(text):
            continue
        start_ms = event.get("tStartMs")
        if start_ms is None:
            continue
        start = float(start_ms) / 1000.0
        duration_ms = event.get("dDurationMs")
        duration = float(duration_ms) / 1000.0 if duration_ms else None
        raw.append(
            {
                "start": start,
                "duration": duration,
                "text": text,
                "order": order,
            }
        )
        order += 1

    if not raw:
        return [], False

    # Deduplicate exact repeated consecutive cues.
    deduped: list[dict[str, Any]] = []
    for item in raw:
        if deduped and deduped[-1]["text"] == item["text"] and abs(item["start"] - deduped[-1]["start"]) < 0.08:
            continue
        deduped.append(item)
    raw = _finish_lines(deduped)
    return (
        [{"start": item["start"], "end": item["end"], "text": item["text"]} for item in raw],
        False,
    )


def parse_vtt(payload: str) -> tuple[list[dict[str, Any]], bool]:
    """Small WebVTT fallback parser."""
    lines = payload.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    raw: list[dict[str, Any]] = []
    auto_markers = "align:start position:" in payload
    time_re = re.compile(
        r"(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{3})\s*-->\s*(?:(\d{1,2}):)?(\d{2}):(\d{2})[.,](\d{3})"
    )
    index = 0
    while index < len(lines):
        match = time_re.search(lines[index])
        if not match:
            index += 1
            continue
        start = int(match.group(1) or 0) * 3600 + int(match.group(2)) * 60 + int(match.group(3)) + int(match.group(4)) / 1000
        end = int(match.group(5) or 0) * 3600 + int(match.group(6)) * 60 + int(match.group(7)) + int(match.group(8)) / 1000
        index += 1
        text_parts: list[str] = []
        while index < len(lines) and lines[index].strip() and not time_re.search(lines[index]):
            text_parts.append(lines[index])
            index += 1
        text = _clean_caption_text(" ".join(text_parts), aggressive=auto_markers)
        if _is_noise(text):
            continue
        raw.append({"start": start, "duration": max(0.2, end - start), "text": text})
    raw = _finish_lines(raw)
    clean = [{"start": item["start"], "end": item["end"], "text": item["text"]} for item in raw]
    if auto_markers:
        # VTT auto captions repeat rolling text; drop consecutive duplicates.
        result: list[dict[str, Any]] = []
        for item in clean:
            if result and (item["text"] == result[-1]["text"] or item["text"].startswith(result[-1]["text"])):
                result[-1] = item
            else:
                result.append(item)
        clean = result
    return clean, auto_markers


def parse_lrc(payload: str, duration: float | None = None) -> list[dict[str, Any]]:
    """Parse LRC (including multiple timestamps per line, [offset:ms])."""
    offset_seconds = 0.0
    offset_match = re.search(r"\[offset:\s*([+-]?\d+)\s*\]", payload, re.IGNORECASE)
    if offset_match:
        # LRC offset: positive means lyrics should appear earlier.
        offset_seconds = -int(offset_match.group(1)) / 1000.0
    timed: list[dict[str, Any]] = []
    order = 0
    for source_line in payload.replace("\r\n", "\n").split("\n"):
        stamps = list(_LRC_RE.finditer(source_line))
        if not stamps:
            continue
        text = clean_text(_LRC_RE.sub("", source_line))
        if not text:
            continue
        for stamp in stamps:
            minutes = int(stamp.group(1))
            seconds = int(stamp.group(2))
            fraction = stamp.group(3) or "0"
            if len(fraction) == 1:
                frac = int(fraction) / 10
            elif len(fraction) == 2:
                frac = int(fraction) / 100
            else:
                frac = int(fraction) / 1000
            start = max(0.0, minutes * 60 + seconds + frac + offset_seconds)
            timed.append({"start": start, "time": start, "text": text, "order": order})
            order += 1
    if not timed:
        raise ValueError("ไม่พบเวลารูปแบบ [นาที:วินาที] ในไฟล์ LRC")
    timed.sort(key=lambda item: (item["time"], item["order"]))
    # Deduplicate identical timestamps (e.g. bilingual translations); keep both joined.
    merged: list[dict[str, Any]] = []
    for item in timed:
        if merged and abs(item["time"] - merged[-1]["time"]) < 0.06:
            if item["text"] not in merged[-1]["text"]:
                merged[-1]["text"] = _join_caption(merged[-1]["text"], item["text"])
        else:
            merged.append({"start": item["time"], "time": item["time"], "text": item["text"]})
    for index, item in enumerate(merged):
        nxt = merged[index + 1]["time"] if index + 1 < len(merged) else None
        end = nxt if nxt is not None else (min(duration, item["start"] + 6.0) if duration else item["start"] + 6.0)
        if duration:
            end = min(end, duration)
        end = max(end, item["start"] + 0.4)
        item["end"] = round(end, 3)
        item["start"] = round(item["start"], 3)
        item.pop("time", None)
    return merged[:600]


def distribute_plain(payload: str, duration: float) -> list[dict[str, Any]]:
    """Spread untimed lyric lines evenly over the song (intro/outro trimmed)."""
    raw_lines = [clean_text(line) for line in payload.replace("\r\n", "\n").split("\n")]
    text_lines = [line for line in raw_lines if line and not _is_noise(line)]
    # Merge very short alternating lines? Keep intentional line breaks.
    if not text_lines:
        raise ValueError("ไม่พบเนื้อร้องในข้อความที่วางมา")
    duration = max(float(duration or 0), 5.0)
    start_at = min(max(3.0, duration * 0.08), duration * 0.2)
    end_at = max(start_at + 2.0, duration - min(6.0, duration * 0.08))
    slot = (end_at - start_at) / len(text_lines)
    result: list[dict[str, Any]] = []
    for index, text in enumerate(text_lines[:400]):
        start = start_at + index * slot
        end = min(duration, start + max(0.6, slot * 0.9))
        result.append({"start": round(start, 3), "end": round(end, 3), "text": text[:240]})
    return result


def parse_user_lyrics(payload: str, duration: float) -> tuple[list[dict[str, Any]], str]:
    """Auto-detect LRC vs plain text and return (lines, mode)."""
    payload = (payload or "").strip()
    if not payload:
        raise ValueError("กรุณาวางเนื้อร้องก่อนบันทึก")
    if len(payload) > 120_000:
        raise ValueError("ข้อความเนื้อร้องยาวเกินไป")
    if _LRC_RE.search(payload):
        return parse_lrc(payload, duration), "lrc"
    return distribute_plain(payload, duration), "plain"


def _pick_caption_url(info: dict[str, Any]) -> tuple[str | None, str, str | None]:
    """Pick the best caption track: Thai manual, Thai auto, English fallback."""
    manual = info.get("subtitles") or {}
    auto = info.get("automatic_captions") or {}

    def find_lang(table: dict[str, Any], prefs: list[str], prefix: str) -> str | None:
        keys = list(table.keys())
        for pref in prefs:
            if pref in table:
                return pref
        for key in keys:
            if key.lower().startswith(prefix):
                return key
        return None

    thai_manual = find_lang(manual, ["th", "th-TH", "th-orig"], "th")
    if thai_manual:
        return _format_url(manual[thai_manual]), "youtube-manual", thai_manual
    thai_auto = find_lang(auto, ["th-orig", "th", "th-TH"], "th")
    if thai_auto:
        return _format_url(auto[thai_auto]), "youtube-auto", thai_auto
    en_manual = find_lang(manual, ["en", "en-US", "en-GB"], "en")
    if en_manual:
        return _format_url(manual[en_manual]), "youtube-manual", en_manual
    en_auto = find_lang(auto, ["en-orig", "en", "en-US"], "en")
    if en_auto:
        return _format_url(auto[en_auto]), "youtube-auto", en_auto
    # Last resort: any manual caption, then any auto caption.
    if manual:
        key = next(iter(manual))
        return _format_url(manual[key]), "youtube-manual", key
    if auto:
        key = next(iter(auto))
        return _format_url(auto[key]), "youtube-auto", key
    return None, "none", None


def _format_url(formats: list[dict[str, Any]]) -> str | None:
    if not formats:
        return None
    for preferred in ("json3", "vtt", "srv3", "srv2", "srv1"):
        for fmt in formats:
            if fmt.get("ext") == preferred and fmt.get("url"):
                return str(fmt["url"])
    for fmt in formats:
        if fmt.get("url") and (fmt.get("ext") in ("json3", "vtt")):
            return str(fmt["url"])
    return None


def fetch_youtube_lyrics(info: dict[str, Any]) -> tuple[list[dict[str, Any]], str, str | None]:
    """Download and parse captions from a yt-dlp info dict. Never raises."""
    try:
        url, source, language = _pick_caption_url(info)
        if not url:
            return [], "none", None
        last_error: Exception | None = None
        for attempt in range(2):
            try:
                request = urllib.request.Request(
                    url,
                    headers={
                        "User-Agent": USER_AGENT,
                        "Accept-Language": "th,en;q=0.8",
                    },
                )
                with urllib.request.urlopen(request, timeout=25) as response:
                    body = response.read().decode("utf-8", errors="replace")
                break
            except (urllib.error.URLError, TimeoutError, OSError) as error:
                last_error = error
                if attempt == 0:
                    time.sleep(1.2)
        else:
            raise last_error or RuntimeError("ไม่สามารถดาวน์โหลดคำบรรยายได้")

        if not body.strip():
            return [], "none", language
        stripped = body.lstrip()
        if stripped.startswith("{"):
            lines, _auto = parse_json3(body)
        else:
            lines, _auto = parse_vtt(body)
        if not lines:
            return [], "none", language
        return lines, source, language
    except Exception:
        return [], "none", None


def clean_youtube_title(title: str) -> str:
    """Tidy common YouTube decorations without touching the actual song name."""
    text = html.unescape(title or "").strip()
    text = re.sub(r"【[^】]*】", " ", text)
    noise = r"(official|mv|m/v|music video|lyric|karaoke|audio|visualizer|remaster(?:ed)?|4k|hd|hq|full|ver\.?|version)"
    text = re.sub(rf"\[[^\]]*{noise}[^\]]*\]", " ", text, flags=re.IGNORECASE)
    text = re.sub(rf"\([^)]*{noise}[^)]*\)", " ", text, flags=re.IGNORECASE)
    text = re.sub(r"\s+", " ", text).strip(" -–|")
    return text or (title or "").strip()
