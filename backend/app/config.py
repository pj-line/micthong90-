"""Configuration and small filesystem helpers for ไมค์ทอง 90."""
from __future__ import annotations

import os
import shutil
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent

DATA_DIR = Path(os.environ.get("MICTHONG_DATA_DIR", str(BACKEND_DIR / "data"))).resolve()
LIBRARY_DIR = DATA_DIR / "library"
TMP_DIR = DATA_DIR / "tmp"
SEED_DIR = BACKEND_DIR / "seed"
DEMO_SEED_DIR = SEED_DIR / "demo"
FRONTEND_DIST = ROOT_DIR / "frontend" / "dist"
TOOLS_DIR = ROOT_DIR / ".tools"

STEMS = ("vocals", "drums", "bass", "guitar", "piano", "other")
DEMO_ID = "demo"

APP_NAME = "ไมค์ทอง 90"
DEMUCS_MODEL = os.environ.get("DEMUCS_MODEL", "htdemucs_6s")


def find_ffmpeg() -> str | None:
    """Locate ffmpeg: env override, PATH, or the bundled .tools folder."""
    override = os.environ.get("FFMPEG_PATH")
    if override and Path(override).exists():
        return stride(override)
    found = shutil.which("ffmpeg")
    if found:
        return stride(found)
    if TOOLS_DIR.exists():
        for candidate in sorted(TOOLS_DIR.glob("ffmpeg/**/bin/ffmpeg.exe")):
            if candidate.exists():
                return stride(str(candidate))
        for candidate in sorted(TOOLS_DIR.glob("ffmpeg/**/bin/ffmpeg")):
            if candidate.exists():
                return stride(str(candidate))
    return None


def stride(ffmpeg_path: str) -> str:
    directory = str(Path(ffmpeg_path).resolve().parent)
    current = os.environ.get("PATH", "")
    if directory.lower() not in current.lower():
        os.environ["PATH"] = directory + os.pathsep + current
    return ffmpeg_path


FFMPEG = find_ffmpeg()

for _directory in (DATA_DIR, LIBRARY_DIR, TMP_DIR):
    _directory.mkdir(parents=True, exist_ok=True)
