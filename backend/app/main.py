"""FastAPI application: JSON API + media files + built SPA."""
from __future__ import annotations

import logging
import mimetypes
import os
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import pipeline
from .config import APP_NAME, DEMO_ID, FRONTEND_DIST, LIBRARY_DIR
from .pipeline import (
    Job,
    canonical_video_id,
    delete_track,
    enqueue_track,
    get_job,
    list_library,
    load_track_meta,
    search_youtube,
    seed_demo,
    start_worker,
    update_lyrics,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
for _noisy in ("httpx2", "httpx", "huggingface_hub", "huggingface_hub.utils._http", "urllib3", "filelock"):
    logging.getLogger(_noisy).setLevel(logging.WARNING)
logger = logging.getLogger("micthong90")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    pipeline.reset_stale_jobs()
    demo = seed_demo()
    logger.info("Demo track seeded: %s", bool(demo))
    start_worker()
    logger.info("%s API ready", APP_NAME)
    yield


app = FastAPI(title=f"{APP_NAME} API", version="1.0.0", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")

_origins = [item.strip() for item in os.environ.get("CORS_ORIGINS", "*").split(",") if item.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins or ["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/media", StaticFiles(directory=str(LIBRARY_DIR)), name="media")


# ---------------------------------------------------------------------------
# Models
# ---------------------------------------------------------------------------

class TrackRequest(BaseModel):
    url: str = Field(min_length=5, max_length=500)


class LyricsRequest(BaseModel):
    text: str = Field(min_length=1, max_length=120_000)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _snapshot(job: Job) -> dict[str, Any]:
    with pipeline._JOBS_LOCK:
        return job.to_dict()


def _status_for(track_id: str) -> dict[str, Any]:
    # A demo or previously finished track in the library is immediately ready.
    if track_id == DEMO_ID:
        meta = load_track_meta(DEMO_ID)
        if meta:
            return {"id": DEMO_ID, "status": "ready", "step": "done", "progress": 100, "track": meta}
    job = get_job(track_id)
    if job:
        return _snapshot(job)
    meta = load_track_meta(track_id)
    if meta:
        return {"id": track_id, "status": "ready", "step": "done", "progress": 100, "track": meta}
    raise HTTPException(status_code=404, detail="ไม่พบงานประมวลผลหรือเพลงนี้")


# ---------------------------------------------------------------------------
# API
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health() -> dict[str, Any]:
    from .config import find_ffmpeg
    from .separator import separator_info

    try:
        import yt_dlp

        ytdlp_version = yt_dlp.version.__version__
    except Exception:
        ytdlp_version = None
    return {
        "ok": True,
        "app": APP_NAME,
        "ffmpeg": find_ffmpeg(),
        "ytDlp": ytdlp_version,
        "separator": separator_info(),
        "libraryCount": len(list_library()),
        "time": time.time(),
    }


@app.get("/api/search")
def search(q: str = Query(min_length=1, max_length=300), limit: int = Query(default=12, ge=1, le=20)) -> dict[str, Any]:
    try:
        results = search_youtube(q, limit)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    except LookupError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except Exception as error:
        message, detail = pipeline._format_error(error)
        logger.warning("Search failed: %s", detail)
        raise HTTPException(status_code=502, detail={"message": message, "detail": detail}) from error
    return {"query": q, "results": results}


@app.get("/api/library")
def library() -> dict[str, Any]:
    return {"tracks": list_library()}


@app.post("/api/tracks", status_code=202)
def add_track(payload: TrackRequest) -> dict[str, Any]:
    url = payload.url.strip()
    video_id = canonical_video_id(url)
    if not video_id:
        raise HTTPException(status_code=400, detail="ลิงก์ YouTube ไม่ถูกต้อง กรุณาวางลิงก์วิดีโอ เช่น https://www.youtube.com/watch?v=...")
    try:
        job = enqueue_track(url)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    snapshot = _snapshot(job)
    if snapshot.get("status") == "ready":
        return snapshot
    return snapshot


@app.get("/api/tracks/{track_id}/status")
def track_status(track_id: str) -> dict[str, Any]:
    if not pipeline.TRACK_ID_RE.match(track_id):
        raise HTTPException(status_code=400, detail="รหัสเพลงไม่ถูกต้อง")
    return _status_for(track_id)


@app.get("/api/tracks/{track_id}")
def get_track(track_id: str) -> dict[str, Any]:
    if not pipeline.TRACK_ID_RE.match(track_id):
        raise HTTPException(status_code=400, detail="รหัสเพลงไม่ถูกต้อง")
    meta = load_track_meta(track_id)
    if not meta:
        job = get_job(track_id)
        if job and job.status in {"queued", "processing"}:
            raise HTTPException(status_code=409, detail="เพลงนี้ยังประมวลผลไม่เสร็จ")
        if job and job.status == "failed":
            raise HTTPException(status_code=422, detail=job.error or "ประมวลผลไม่สำเร็จ")
        raise HTTPException(status_code=404, detail="ไม่พบเพลงนี้ในห้องเพลง")
    return meta


@app.put("/api/tracks/{track_id}/lyrics")
def put_lyrics(track_id: str, payload: LyricsRequest) -> dict[str, Any]:
    if not pipeline.TRACK_ID_RE.match(track_id):
        raise HTTPException(status_code=400, detail="รหัสเพลงไม่ถูกต้อง")
    try:
        meta = update_lyrics(track_id, payload.text)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    except LookupError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    return meta


@app.delete("/api/tracks/{track_id}")
def remove_track(track_id: str) -> dict[str, Any]:
    if not pipeline.TRACK_ID_RE.match(track_id):
        raise HTTPException(status_code=400, detail="รหัสเพลงไม่ถูกต้อง")
    try:
        delete_track(track_id)
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    except LookupError as error:
        raise HTTPException(status_code=404, detail=str(error)) from error
    except RuntimeError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    return {"ok": True, "id": track_id}


# ---------------------------------------------------------------------------
# SPA + static frontend
# ---------------------------------------------------------------------------

@app.get("/", include_in_schema=False)
def spa_root() -> Any:
    return _serve_index()


@app.get("/{full_path:path}", include_in_schema=False)
def spa_catch_all(full_path: str) -> Any:
    if full_path.startswith("api/") or full_path == "api":
        return JSONResponse({"detail": "ไม่พบ API นี้"}, status_code=404)
    if FRONTEND_DIST.exists():
        candidate = (FRONTEND_DIST / full_path).resolve()
        try:
            candidate.relative_to(FRONTEND_DIST.resolve())
        except ValueError:
            return JSONResponse({"detail": "Not found"}, status_code=404)
        if candidate.is_file():
            media_type, _encoding = mimetypes.guess_type(str(candidate))
            return FileResponse(candidate, media_type=media_type)
    if Path(full_path).suffix and full_path.startswith(("assets/", "icons/")) or full_path in {"favicon.ico", "sw.js", "manifest.webmanifest"}:
        return JSONResponse({"detail": "Not found"}, status_code=404)
    return _serve_index()


def _serve_index() -> Any:
    index = FRONTEND_DIST / "index.html"
    if index.exists():
        return FileResponse(index, media_type="text/html", headers={"Cache-Control": "no-cache"})
    return HTMLResponse(
        """<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ไมค์ทอง 90 API</title>
        <style>body{font-family:system-ui;background:#120a2a;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0}
        main{max-width:520px;padding:32px;text-align:center}code{background:#2a1858;padding:3px 8px;border-radius:6px}
        a{color:#ffd23f}</style></head><body><main><h1>ไมค์ทอง 90 — API พร้อมทำงาน</h1>
        <p>ยังไม่ได้ build หน้าเว็บ (frontend) สำหรับโหมดพัฒนาให้เปิด <code>http://localhost:5173</code></p>
        <p>หรือรัน <code>npm run build</code> ที่โฟลเดอร์ <code>frontend</code> แล้วเปิดหน้านี้ใหม่</p>
        <p><a href="/api/docs">ดู API docs</a></p></main></body></html>"""
    )
