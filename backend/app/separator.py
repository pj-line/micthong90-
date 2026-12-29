"""Lazy loader for the Demucs 6-stem separator (keeps worker cold-start fast)."""
from __future__ import annotations

import os
import threading
from typing import Any, Callable

from .config import DEMUCS_MODEL

_LOCK = threading.Lock()
_SEPARATOR: Any = None
_MODEL_NAME: str | None = None


def get_separator(callback: Callable[[dict[str, Any]], None]):
    """Return a cached Demucs Separator; loads model on first call.

    Only called from the single processing worker thread, so swapping the
    progress callback on the cached instance is safe.
    """
    global _SEPARATOR, _MODEL_NAME
    with _LOCK:
        if _SEPARATOR is None:
            import torch
            from demucs.api import Separator

            device = os.environ.get("DEMUCS_DEVICE") or ("cuda" if torch.cuda.is_available() else "cpu")
            jobs = 0
            try:
                _SEPARATOR = Separator(
                    model=DEMUCS_MODEL,
                    device=device,
                    shifts=1,
                    overlap=0.25,
                    split=True,
                    jobs=jobs,
                    progress=False,
                    callback=callback,
                )
            except Exception:
                # If CUDA init fails on a server (bad driver / no GPU), fall back to CPU.
                if device == "cuda":
                    _SEPARATOR = Separator(
                        model=DEMUCS_MODEL,
                        device="cpu",
                        shifts=1,
                        overlap=0.25,
                        split=True,
                        jobs=jobs,
                        progress=False,
                        callback=callback,
                    )
                else:
                    raise
            _MODEL_NAME = DEMUCS_MODEL
        else:
            _SEPARATOR.update_parameter(callback=callback)
        return _SEPARATOR


def separator_info() -> dict[str, Any]:
    try:
        import torch

        return {
            "model": _MODEL_NAME or DEMUCS_MODEL,
            "loaded": _SEPARATOR is not None,
            "cuda": bool(torch.cuda.is_available()),
            "device": torch.cuda.get_device_name(0) if torch.cuda.is_available() else "cpu",
            "torch": torch.__version__,
        }
    except Exception as error:  # pragma: no cover - diagnostics only
        return {"model": DEMUCS_MODEL, "loaded": False, "error": str(error)}
