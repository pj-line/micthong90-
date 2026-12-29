"""Generate the original bundled demo song for ไมค์ทอง 90.

Everything here is synthesised from scratch with numpy: an original upbeat
90s Thai-pop / luk-tung-flavoured backing track, a guide-melody "vocal" stem
and original lyrics written for this project. No copyrighted recording or
lyrics are involved.

Usage (from repo root):
    backend/.venv/Scripts/python.exe backend/scripts/generate_demo.py
"""
from __future__ import annotations

import json
import math
import shutil
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import scipy.signal as signal
import soundfile as sf

BACKEND_DIR = Path(__file__).resolve().parent.parent
ROOT_DIR = BACKEND_DIR.parent
OUT_DIR = BACKEND_DIR / "seed" / "demo"
TMP_DIR = BACKEND_DIR / "data" / "tmp" / "demo-build"

SR = 44100
BPM = 112.0
BEAT = 60.0 / BPM
BAR = 4.0 * BEAT
BARS = 36
TAIL = 1.6
TOTAL_SECONDS = BARS * BAR + TAIL
N = int(round(TOTAL_SECONDS * SR))
RNG = np.random.default_rng(1990)

STEPS = ("vocals", "drums", "bass", "guitar", "piano", "other")
STEMS = STEPS

# ---------------------------------------------------------------------------
# Harmony map
# ---------------------------------------------------------------------------

CHORDS: dict[str, dict[str, object]] = {
    "Am": {"bass": 45, "notes": [57, 60, 64, 67]},
    "F": {"bass": 41, "notes": [53, 57, 60, 64]},
    "C": {"bass": 48, "notes": [60, 64, 67, 72]},
    "G": {"bass": 43, "notes": [55, 59, 62, 67]},
    "E": {"bass": 40, "notes": [52, 56, 59, 62]},
}

PROGRESSION = (
    # intro (4)
    ["Am", "F", "C", "G"]
    # verse 1 (8)
    + ["Am", "F", "C", "G", "Am", "F", "C", "G"]
    # chorus (8)
    + ["F", "G", "Am", "Am", "F", "G", "C", "E"]
    # verse 2 (8)
    + ["Am", "F", "C", "G", "Am", "F", "C", "G"]
    # final hook (4)
    + ["F", "G", "C", "G"]
    # outro (4)
    + ["Am", "F", "C", "Am"]
)
assert len(PROGRESSION) == BARS

# Original lyrics written for this demo (14 lines x 2 bars).
LYRICS = [
    "เสียงเพลงจากเวทีไฟสีชมพู",
    "ค่ำคืนวันศุกร์ที่ฉันเฝ้ารอ",
    "เธอเดินเข้ามาพร้อมรอยยิ้มบางเบา",
    "ใจดวงนี้ก็เต้นแรงขึ้นทันใด",
    "อยากร้องเพลงนี้ให้เธอได้ฟัง",
    "อยากบอกว่ารักเธอมากแค่ไหน",
    "แม้ถนนสายนี้จะยาวไกล",
    "ขอมีเธอเคียงข้างกันไปตลอดกาล",
    "ไฟดิสโก้หมุนวนเหมือนความฝัน",
    "จังหวะหัวใจเราสองประสาน",
    "เก็บคืนนี้ไว้ในความทรงจำ",
    "แล้วค่อยพบกันใหม่ในเพลงถัดไป",
    "อยากร้องเพลงนี้ให้เธอได้ฟัง",
    "ขอบคุณที่ร่วมร้องเพลงนี้",
]

# Melody (MIDI notes) per line, following the two chords of that line.
MELODIES = [
    [69, 72, 74, 76, 76, 74, 72, 69],          # Am | F
    [72, 74, 72, 71, 69, 71, 72, 69],          # Am | F
    [76, 74, 72, 71, 69, 71, 72, 74, 71],      # C  | G
    [72, 74, 76, 79, 76, 74, 72, 71, 74],      # C  | G
    [77, 76, 74, 72, 74, 76, 74, 71],          # F  | G
    [69, 72, 74, 77, 76, 74, 72, 74],          # F  | G
    [76, 74, 72, 69, 71, 72, 69],              # Am | Am
    [72, 74, 76, 79, 77, 76, 74, 72, 71],      # F  | G
    [69, 72, 74, 72, 69, 72, 74, 72],          # Am | F
    [76, 74, 72, 71, 72, 74, 76, 71],          # C  | G
    [69, 71, 72, 74, 72, 71, 69, 72],          # Am | F
    [72, 74, 76, 79, 77, 76, 74, 72, 69],      # Am | F
    [77, 76, 74, 72, 74, 76, 74, 71],          # F  | G
    [72, 74, 76, 74, 72, 74, 79],              # C  | G
]

RHYTHMS = {
    7: [0.0, 0.5, 1.0, 1.5, 2.0, 3.0, 4.0],
    8: [0.0, 0.5, 1.0, 1.5, 2.0, 2.75, 3.5, 4.0],
    9: [0.0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.25, 4.0, 4.5],
}


def midi_to_hz(midi: float) -> float:
    return 440.0 * (2.0 ** ((midi - 69.0) / 12.0))


def section_of(bar: int) -> str:
    if bar < 4:
        return "intro"
    if bar < 12:
        return "verse"
    if bar < 20:
        return "chorus"
    if bar < 28:
        return "verse2"
    if bar < 32:
        return "hook"
    return "outro"


# ---------------------------------------------------------------------------
# Buffers & utility DSP
# ---------------------------------------------------------------------------

def new_buffer(stereo: bool = True) -> np.ndarray:
    return np.zeros((2, N), dtype=np.float64) if stereo else np.zeros((N,), dtype=np.float64)


def add_mono(buffer: np.ndarray, sound: np.ndarray, start: float, gain: float = 1.0, pan: float = 0.0) -> None:
    """Add a mono clip to a stereo buffer with equal-power panning (-1..1)."""
    index = int(round(start * SR))
    if index >= N or index + len(sound) <= 0:
        return
    end = min(N, index + len(sound))
    clip = sound[: end - index] * gain
    angle = (pan + 1.0) * math.pi / 4.0
    buffer[0, index:end] += clip * math.cos(angle)
    buffer[1, index:end] += clip * math.sin(angle)


def add_stereo(buffer: np.ndarray, sound: np.ndarray, start: float, gain: float = 1.0) -> None:
    index = int(round(start * SR))
    if index >= N or index + sound.shape[1] <= 0:
        return
    end = min(N, index + sound.shape[1])
    buffer[:, index:end] += sound[:, : end - index] * gain


def lowpass(x: np.ndarray, cutoff: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, cutoff / (SR / 2), btype="low", output="sos")
    return signal.sosfilt(sos, x)


def highpass(x: np.ndarray, cutoff: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, cutoff / (SR / 2), btype="high", output="sos")
    return signal.sosfilt(sos, x)


def bandpass(x: np.ndarray, low: float, high: float, order: int = 2) -> np.ndarray:
    sos = signal.butter(order, [low / (SR / 2), high / (SR / 2)], btype="bandpass", output="sos")
    return signal.sosfilt(sos, x)


def envelope_ar(length: int, attack: float, release: float, curve: float = 1.0) -> np.ndarray:
    env = np.ones(length, dtype=np.float64)
    a = min(length, max(1, int(attack * SR)))
    r = min(length, max(1, int(release * SR)))
    env[:a] *= np.linspace(0.0, 1.0, a, endpoint=False) ** curve
    env[-r:] *= np.linspace(1.0, 0.0, r, endpoint=True) ** curve
    return env


def soft_limit(x: np.ndarray, ceiling: float = 0.94) -> np.ndarray:
    peak = float(np.max(np.abs(x))) or 1.0
    return np.tanh((x / peak) * 1.35) / math.tanh(1.35) * ceiling


def rms_normalise(x: np.ndarray, target_db: float, ceiling: float = 0.92) -> np.ndarray:
    """Set RMS level, then peak-guard transparently (no waveshaping)."""
    rms = float(np.sqrt(np.mean(np.square(x)))) or 1.0
    target = 10.0 ** (target_db / 20.0)
    y = x * (target / rms)
    peak = float(np.max(np.abs(y))) or 1.0
    if peak > ceiling:
        y *= ceiling / peak
    return y


# ---------------------------------------------------------------------------
# Drum synthesis
# ---------------------------------------------------------------------------

def kick() -> np.ndarray:
    length = int(0.38 * SR)
    t = np.arange(length) / SR
    freq = 46.0 + 115.0 * np.exp(-t / 0.035)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * np.exp(-t / 0.17)
    click = RNG.normal(0, 1, length) * np.exp(-t / 0.004) * 0.22
    return body + click


def snare() -> np.ndarray:
    length = int(0.34 * SR)
    t = np.arange(length) / SR
    noise = RNG.normal(0, 1, length)
    noise = bandpass(noise, 1400, 6500, 2) * (np.exp(-t / 0.085) + 0.25 * np.exp(-t / 0.19))
    tone = np.sin(2 * np.pi * (185 + 45 * np.exp(-t / 0.02)) * t) * np.exp(-t / 0.075)
    return (noise * 0.9 + tone * 0.55)


def clap() -> np.ndarray:
    length = int(0.32 * SR)
    t = np.arange(length) / SR
    out = np.zeros(length)
    for delay in (0.0, 0.011, 0.023, 0.035):
        offset = int(delay * SR)
        burst_len = length - offset
        tt = np.arange(burst_len) / SR
        out[offset:] += RNG.normal(0, 1, burst_len) * np.exp(-tt / 0.055) * (0.65 + 0.35 * (delay == 0.035))
    out = bandpass(out, 950, 4200, 2)
    return out


def hat(open_hat: bool = False) -> np.ndarray:
    length = int((0.28 if open_hat else 0.07) * SR)
    t = np.arange(length) / SR
    noise = RNG.normal(0, 1, length)
    noise = highpass(noise, 6500, 3)
    env = np.exp(-t / (0.11 if open_hat else 0.018))
    return noise * env


def shaker() -> np.ndarray:
    length = int(0.07 * SR)
    t = np.arange(length) / SR
    noise = bandpass(RNG.normal(0, 1, length), 3200, 8500, 2)
    env = np.minimum(1.0, t / 0.012) * np.exp(-t / 0.022)
    return noise * env


def crash() -> np.ndarray:
    length = int(1.45 * SR)
    t = np.arange(length) / SR
    noise = highpass(RNG.normal(0, 1, length), 2800, 2)
    env = np.exp(-t / 0.42) + 0.35 * np.exp(-t / 0.11)
    return noise * env


def tom(freq: float) -> np.ndarray:
    length = int(0.32 * SR)
    t = np.arange(length) / SR
    sweep = freq * (1.0 + 0.55 * np.exp(-t / 0.03))
    phase = 2 * np.pi * np.cumsum(sweep) / SR
    body = np.sin(phase) * np.exp(-t / 0.14)
    click = RNG.normal(0, 1, length) * np.exp(-t / 0.006) * 0.18
    return body + click


def build_drums() -> np.ndarray:
    buf = new_buffer()
    k = kick()
    s = snare()
    c = clap()
    ch = hat(False)
    oh = hat(True)
    shk = shaker()
    cr = crash()
    toms = {name: tom(freq) for name, freq in {"hi": 205.0, "mid": 150.0, "lo": 104.0}.items()}

    for bar in range(BARS):
        section = section_of(bar)
        if bar == 35:
            # Final hit and let it ring.
            add_mono(buf, k, bar * BAR, 1.0)
            add_stereo(buf, np.stack([cr, cr]) * 0.72, bar * BAR, 0.9)
            add_mono(buf, s, bar * BAR, 0.62)
            break

        intro_light = section == "intro" and bar < 2
        chorus = section in {"chorus", "hook"}
        verse = section in {"verse", "verse2"}

        # Kick pattern (16th grid indices)
        if intro_light:
            kicks = [0, 8]
        elif chorus:
            kicks = [0, 6, 8, 10]
        elif verse:
            kicks = [0, 6, 8]
        else:
            kicks = [0, 6, 8, 11]
        for step in kicks:
            add_mono(buf, k, bar * BAR + step * BEAT / 4.0, 1.0 if step in (0, 8) else 0.9)

        # Snare backbeat
        if not (section == "intro" and bar == 0):
            for step in (4, 12):
                add_mono(buf, s, bar * BAR + step * BEAT / 4.0, 0.82)
            if chorus:
                for step in (4, 12):
                    add_mono(buf, c, bar * BAR + step * BEAT / 4.0, 0.42, pan=0.16)
                    add_mono(buf, c, bar * BAR + step * BEAT / 4.0 + 0.004, 0.32, pan=-0.2)

        # Hats / shaker
        hat_steps = range(0, 16, 2) if not intro_light else range(0, 16, 4)
        for step in hat_steps:
            accent = 0.34 if step % 4 == 2 else 0.24
            if intro_light:
                accent *= 0.8
            add_mono(buf, ch, bar * BAR + step * BEAT / 4.0, accent, pan=-0.12)
        if not intro_light:
            for step in (3, 7, 11, 15):
                add_mono(buf, shk, bar * BAR + step * BEAT / 4.0, 0.15, pan=0.3)
        if chorus or section == "outro":
            add_mono(buf, oh, bar * BAR + 14 * BEAT / 4.0, 0.24, pan=0.18)
        if section == "intro" and bar >= 2:
            add_mono(buf, ch, bar * BAR + 0.5 * BEAT, 0.25, pan=0.2)

        # Little tom fill at the end of 8-bar sections.
        if bar in (11, 19, 27, 31):
            base = bar * BAR + 12 * BEAT / 4.0
            add_mono(buf, toms["hi"], base + 0.0 * BEAT / 2.0, 0.55, pan=0.25)
            add_mono(buf, toms["hi"], base + 1.0 * BEAT / 2.0, 0.6, pan=0.1)
            add_mono(buf, toms["mid"], base + 2.0 * BEAT / 2.0, 0.66, pan=-0.15)
            add_mono(buf, toms["lo"], base + 3.0 * BEAT / 2.0, 0.72, pan=-0.3)
            add_mono(buf, s, base + 3.5 * BEAT / 2.0, 0.5)
        # Crash on section downbeats.
        if bar in (4, 12, 20, 28, 32):
            add_stereo(buf, np.stack([cr, cr]) * RNG.uniform(0.88, 1.0), bar * BAR, 0.52)
        # Soft tambourine-ish sparkle on the hook.
        if section == "hook" and bar % 2 == 0:
            add_mono(buf, ch, bar * BAR + 2 * BEAT, 0.18, pan=0.3)

    # Gentle bus glue: very mild high-pass + saturation.
    buf = highpass(buf, 28, 2)
    return rms_normalise(buf, -16.5, 1.6)


# ---------------------------------------------------------------------------
# Bass
# ---------------------------------------------------------------------------

def synth_bass_note(midi: float, duration: float, velocity: float = 1.0) -> np.ndarray:
    length = int(duration * SR)
    t = np.arange(length) / SR
    freq = midi_to_hz(midi)
    # Warm synth bass: fundamental + filtered saw harmonics.
    raw = np.zeros(length)
    for h in range(1, 9):
        raw += np.sin(2 * np.pi * freq * h * t + 0.13 * h) / (h ** 1.35)
    raw = lowpass(raw, 520, 2)
    sub = np.sin(2 * np.pi * freq * t) * 0.9
    env = np.minimum(1.0, t / 0.008) * (0.72 + 0.28 * np.exp(-t / 0.12))
    rel = np.minimum(1.0, np.maximum(0.0, (duration - t) / 0.045))
    tone = (raw * 0.5 + sub * 0.65) * env * rel
    return np.tanh(tone * 1.25) * velocity


def build_bass() -> np.ndarray:
    buf = new_buffer()
    for bar in range(BARS):
        chord = CHORDS[PROGRESSION[bar]]
        root = int(chord["bass"])
        section = section_of(bar)
        if bar == 35:
            add_mono(buf, synth_bass_note(root - 12 + 12, 2.8, 0.95), bar * BAR, 0.92)
            continue
        if section == "intro" and bar < 2:
            pattern = [(0, 2.0, 0), (4, 2.0, 0)]
        elif section == "intro":
            pattern = [(0, 1.0, 0), (2, 1.0, 0), (4, 1.0, 7), (6, 1.0, 12)]
        elif section in {"chorus", "hook"}:
            pattern = [(0, 0.85, 0), (1, 0.42, 12), (2, 0.9, 0), (3, 0.45, 0), (4, 0.9, 7), (5, 0.45, 12), (6, 0.9, 10), (7, 0.45, 12)]
        elif section == "outro":
            pattern = [(0, 1.0, 0), (2, 0.9, 0), (3.5, 0.45, 7), (4, 1.0, 0), (6, 0.9, 12)]
        else:
            pattern = [(0, 0.9, 0), (1.5, 0.45, 0), (2, 0.9, 0), (3, 0.45, 12), (4, 0.9, 7), (5.5, 0.45, 12), (6, 0.9, 10), (7, 0.45, 7)]
        for start_beat, length_beats, semis in pattern:
            velocity = 1.0 if semis == 0 else 0.86
            note = synth_bass_note(root + semis, length_beats * BEAT * 0.94, velocity)
            add_mono(buf, note, bar * BAR + start_beat * BEAT, 0.84)
    buf = lowpass(buf, 2400, 2)
    return rms_normalise(buf, -19.5, 0.93)


# ---------------------------------------------------------------------------
# Electric piano
# ---------------------------------------------------------------------------

def ep_note(midi: float, duration: float, velocity: float = 1.0) -> np.ndarray:
    length = int(max(0.25, duration) * SR)
    t = np.arange(length) / SR
    freq = midi_to_hz(midi)
    # FM-ish tine piano: slightly inharmonic partials with independent decays.
    partials = [(1.0, 1.0, 1.6), (2.0, 0.42, 1.0), (3.0, 0.17, 0.65), (4.02, 0.09, 0.45), (6.03, 0.04, 0.25)]
    tone = np.zeros(length)
    for ratio, amp, decay in partials:
        tone += amp * np.sin(2 * np.pi * freq * ratio * t + 0.4 * ratio) * np.exp(-t / decay)
    attack = np.minimum(1.0, t / 0.004)
    release = np.minimum(1.0, np.maximum(0.0, (duration - t) / 0.09))
    return tone * attack * release * velocity * 0.5


def build_piano() -> np.ndarray:
    buf = new_buffer()
    for bar in range(BARS):
        chord_name = PROGRESSION[bar]
        notes = list(CHORDS[chord_name]["notes"])
        section = section_of(bar)

        if bar == 35:
            for i, midi in enumerate(notes + [72]):
                add_mono(buf, ep_note(midi, 3.2, 0.82), bar * BAR + i * 0.025, 0.62, pan=-0.18 + i * 0.11)
            continue

        if section in {"intro", "outro"}:
            # Bright rolling arpeggio 8ths.
            order = [0, 1, 2, 3, 2, 1, 2, 3] if section == "intro" else [0, 1, 2, 1, 3, 2, 1, 2]
            for step, idx in enumerate(order):
                midi = notes[idx] + (12 if step in (3, 7) else 0)
                vel = 0.8 if step % 4 == 0 else 0.62
                if section == "intro" and bar < 2:
                    vel *= 0.9
                add_mono(buf, ep_note(midi, 0.55, vel), bar * BAR + step * BEAT * 0.5, 0.58, pan=-0.2 + 0.08 * (idx % 4))
            if bar < 2 or section == "outro":
                continue

        if section in {"chorus", "hook"}:
            hits = [(0, 1.5, 0.95), (2, 0.9, 0.72), (4, 1.5, 0.9), (6, 0.9, 0.7), (7.5, 0.5, 0.55)]
        elif section == "intro":
            hits = [(0, 1.8, 0.85), (4, 1.8, 0.8)]
        else:
            hits = [(0, 1.4, 0.86), (2.5, 0.75, 0.6), (4, 1.2, 0.8), (6.5, 0.65, 0.56)]

        for start_beat, length_beats, vel in hits:
            for i, midi in enumerate(notes):
                start = bar * BAR + start_beat * BEAT + i * 0.008
                add_mono(buf, ep_note(midi, length_beats * BEAT * 1.15, vel), start, 0.52, pan=-0.22 + i * 0.15)
        # A small high answer phrase on the offbeat for sparkle.
        if section in {"chorus", "hook"} and bar % 2 == 1:
            top = notes[-1] + 12
            for k, step in enumerate((3.0, 3.5, 5.0, 5.5)):
                add_mono(buf, ep_note(top - [0, 2, 4, 2][k], 0.35, 0.5), bar * BAR + step * BEAT, 0.42, pan=0.26)
    buf = lowpass(buf, 6500, 1)
    return rms_normalise(buf, -21.0, 1.0)


# ---------------------------------------------------------------------------
# Guitar (Karplus-Strong plucked strings)
# ---------------------------------------------------------------------------

def pluck(midi: float, duration: float, velocity: float = 1.0, brightness: float = 0.5) -> np.ndarray:
    freq = midi_to_hz(midi)
    length = int(max(duration, 0.5) * SR)
    period = max(2, int(round(SR / freq)))
    buf = RNG.normal(0, 1, period)
    # Brightness shaping + remove DC.
    buf = buf - buf.mean()
    lp = lowpass(buf, 1200 + 3800 * brightness, 1)
    buf = buf * 0.55 + lp * 0.55
    out = np.zeros(length)
    damp = 0.9965 - 0.0007 * (1.0 - brightness)
    prev = 0.0
    pos = 0
    for i in range(length):
        current = buf[pos]
        out[i] = current
        nxt = damp * 0.5 * (current + prev)
        prev = current
        buf[pos] = nxt
        pos += 1
        if pos >= period:
            pos = 0
    t = np.arange(length) / SR
    env = np.minimum(1.0, t / 0.002) * np.minimum(1.0, np.maximum(0.0, (duration - t) / 0.06))
    out = highpass(out, 130, 2)
    out *= env * velocity
    return out * 0.8


def build_guitar() -> np.ndarray:
    buf = new_buffer()
    for bar in range(BARS):
        chord_name = PROGRESSION[bar]
        notes = list(CHORDS[chord_name]["notes"])
        section = section_of(bar)
        if bar == 35:
            for i, midi in enumerate(notes + [notes[0] + 12, notes[1] + 12]):
                add_mono(buf, pluck(midi + 12, 3.0, 0.7, 0.6), bar * BAR + i * 0.03, 0.62, pan=0.24 - 0.05 * i)
            continue
        if section == "intro" and bar < 2:
            pattern = [(0, 0, 0.5), (4, 1, 0.45), (8, 2, 0.5), (12, 1, 0.42)]
            for step, idx, vel in pattern:
                add_mono(buf, pluck(notes[idx] + 12, 0.9, vel, 0.38), bar * BAR + step * BEAT / 4.0, 0.56, pan=0.24)
            continue

        if section in {"chorus", "hook"}:
            # Driving 8th-note arpeggio with octave top notes.
            order = [0, 1, 2, 3, 2, 1, 2, 3]
            for step, idx in enumerate(order):
                midi = notes[idx] + (12 if step % 4 == 2 else 0) + 12
                vel = 0.82 if step % 2 == 0 else 0.62
                add_mono(buf, pluck(midi, 0.62, vel, 0.62), bar * BAR + step * 0.5 * BEAT, 0.52, pan=0.24)
            # Light upstroke layer.
            if bar % 2 == 1:
                for k, idx in enumerate((0, 1, 2, 3)):
                    add_mono(buf, pluck(notes[idx] + 12, 0.3, 0.42, 0.7), bar * BAR + 3.5 * BEAT + k * 0.018, 0.45, pan=0.28)
        elif section in {"verse", "verse2"}:
            # Syncopated arpeggio with palm-muted ghost plucks.
            order = [0, 2, 1, 2, 3, 2, 1, 2]
            for step, idx in enumerate(order):
                midi = notes[idx] + 12
                vel = 0.72 if step in (0, 4) else 0.52
                add_mono(buf, pluck(midi, 0.55, vel, 0.52), bar * BAR + step * 0.5 * BEAT, 0.46, pan=0.24)
            for step in (1.5, 3.5, 5.5, 7.5):
                add_mono(buf, pluck(notes[0] + 12, 0.16, 0.34, 0.35), bar * BAR + step * 0.5 * BEAT, 0.38, pan=0.14)
        elif section == "outro":
            for step, idx in enumerate([0, 1, 2, 3, 2, 1, 2, 3]):
                add_mono(buf, pluck(notes[idx] + 12, 0.8, 0.6, 0.5), bar * BAR + step * 0.5 * BEAT, 0.48, pan=0.24)
    buf = highpass(lowpass(buf, 7200, 1), 150, 2)
    return rms_normalise(buf, -23.0, 1.2)


# ---------------------------------------------------------------------------
# Pads / strings / organ (other stem)
# ---------------------------------------------------------------------------

def saw_voice(freq: float, length: int, detune_cents: float = 0.0) -> np.ndarray:
    t = np.arange(length) / SR
    f = freq * (2.0 ** (detune_cents / 1200.0))
    out = np.zeros(length)
    # Band-limited saw approximation (sum harmonics until Nyquist).
    max_h = max(1, min(24, int((SR * 0.45) / f)))
    for h in range(1, max_h + 1):
        out += np.sin(2 * np.pi * f * h * t + 0.37 * h) / h
    return out * 0.55


def build_other() -> np.ndarray:
    buf = new_buffer()
    for bar in range(BARS):
        chord_name = PROGRESSION[bar]
        notes = list(CHORDS[chord_name]["notes"])
        section = section_of(bar)
        duration_bar = BAR * (1.05 if section not in {"intro", "outro"} else 1.15)
        if bar == BARS - 1:
            duration_bar = BAR + 1.2

        # String pad — starts soft, grows in the chorus, goes big in outro.
        if section == "intro" and bar < 2:
            pad_gain = 0.55
        elif section in {"chorus", "hook"}:
            pad_gain = 0.95
        elif section == "outro":
            pad_gain = 0.8
        else:
            pad_gain = 0.65

        if bar % 1 == 0:
            length = int(duration_bar * SR)
            t = np.arange(length) / SR
            env = np.minimum(1.0, t / 0.22) * np.minimum(1.0, np.maximum(0.0, (duration_bar - t) / 0.32))
            left = np.zeros(length)
            right = np.zeros(length)
            for midi in notes[:4]:
                freq = midi_to_hz(midi)
                left += saw_voice(freq, length, -7.0) + 0.4 * saw_voice(freq * 2, length, -3.0)
                right += saw_voice(freq, length, +7.0) + 0.4 * saw_voice(freq * 2, length, +4.0)
            # Sub-octave body for warmth.
            sub = np.sin(2 * np.pi * midi_to_hz(notes[0] - 12) * t) * 0.35
            left = lowpass(left, 1900, 2) + sub
            right = lowpass(right, 1900, 2) + sub
            add_stereo(buf, np.stack([left * env, right * env]) * pad_gain, bar * BAR, 0.105)

        # Warm organ chord in chorus + final hook for that 90s stage sound.
        if section in {"chorus", "hook"} and bar not in (3, 11):
            length = int((BEAT * 1.8) * SR)
            t = np.arange(length) / SR
            env = np.minimum(1.0, t / 0.03) * np.minimum(1.0, np.maximum(0.0, (BEAT * 1.8 - t) / 0.12))
            organ = np.zeros(length)
            for midi in notes:
                freq = midi_to_hz(midi + 12)
                organ += np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2 * t) + 0.18 * np.sin(2 * np.pi * freq * 3 * t)
            organ = lowpass(organ * env, 4200, 2)
            for beat in (0.0, 1.5, 2.5):
                add_stereo(buf, np.stack([organ, organ]) * 0.85, bar * BAR + beat * BEAT, 0.055)

        # Soft glockenspiel / bell sparkle at phrase starts.
        if bar in (2, 4, 12, 20, 28, 32):
            sparkle_notes = [notes[-1] + 24, notes[1] + 24, notes[2] + 24, notes[-1] + 12]
            for k, midi in enumerate(sparkle_notes):
                length = int(1.3 * SR)
                t = np.arange(length) / SR
                freq = midi_to_hz(midi)
                bell = (np.sin(2 * np.pi * freq * t) + 0.35 * np.sin(2 * np.pi * freq * 2.76 * t)) * np.exp(-t / 0.35)
                bell *= np.minimum(1.0, t / 0.004)
                add_mono(buf, bell, bar * BAR + k * 0.5 * BEAT, 0.11, pan=(-0.45 if k % 2 == 0 else 0.45))

    # Airy swell into the chorus and final hook.
    for bar in (12, 28):
        length = int(1.5 * SR)
        t = np.arange(length) / SR
        noise = highpass(RNG.normal(0, 1, length), 3000, 2)
        env = (t / 1.5) ** 2.2 * np.minimum(1.0, (1.5 - t) / 0.08)
        swell = noise * env
        add_stereo(buf, np.stack([swell, np.roll(swell, 300)]) , bar * BAR - 1.45, 0.16)

    buf = highpass(buf, 95, 2)
    return rms_normalise(buf, -25.5, 0.88)


# ---------------------------------------------------------------------------
# Guide melody "vocals"
# ---------------------------------------------------------------------------

def guide_note(midi: float, duration: float, velocity: float = 1.0, vibrato_delay: float = 0.14) -> np.ndarray:
    length = int((duration + 0.09) * SR)
    t = np.arange(length) / SR
    freq0 = midi_to_hz(midi)
    # Late vibrato, like a singer holding a note.
    vib_env = np.clip((t - vibrato_delay) / 0.22, 0.0, 1.0)
    vibrato = 1.0 + 0.0075 * vib_env * np.sin(2 * np.pi * 5.7 * t)
    # Tiny scoop into the note gives it a vocal-like onset.
    scoop = 1.0 - 0.018 * np.exp(-t / 0.035)
    freq = freq0 * vibrato * scoop
    phase = 2 * np.pi * np.cumsum(freq) / SR

    tone = np.zeros(length)
    # Reed/vocal-ish harmonic recipe.
    harmonics = [(1, 1.0), (2, 0.52), (3, 0.38), (4, 0.2), (5, 0.16), (6, 0.08), (7, 0.06), (8, 0.035)]
    for h, amp in harmonics:
        tone += amp * np.sin(h * phase + 0.25 * h)
    # Nasal formant colour around 900 Hz / 1500 Hz.
    formant = bandpass(tone, 650, 1400, 2) * 0.5 + bandpass(tone, 1300, 2600, 2) * 0.22
    tone = tone * 0.52 + formant

    breath = bandpass(RNG.normal(0, 1, length), 1800, 5200, 2) * 0.03
    attack = np.clip(t / 0.035, 0.0, 1.0)
    release = np.clip((duration + 0.09 - t) / 0.11, 0.0, 1.0)
    env = attack * release * (0.88 + 0.12 * np.exp(-t / 0.22))
    return (tone + breath) * env * velocity


def build_vocals() -> tuple[np.ndarray, list[dict[str, object]]]:
    buf = new_buffer()
    lyrics_meta: list[dict[str, object]] = []

    # Short wordless intro vocalise ("อา...") in bars 2-3.
    for bar, phrase in ((2, [(67, 0.9), (69, 0.5), (72, 1.0), (69, 0.9)]), (3, [(71, 0.9), (69, 0.5), (67, 1.3)])):
        cursor = 0.0
        for midi, beats in phrase:
            note = guide_note(midi, beats * BEAT * 0.92, 0.5)
            add_mono(buf, note, bar * BAR + cursor, 0.75)
            cursor += beats

    # 14 lyric lines, each two bars, starting at bar 4.
    for line_index, (text, melody) in enumerate(zip(LYRICS, MELODIES)):
        start_bar = 4 + line_index * 2
        line_start = start_bar * BAR
        onsets = RHYTHMS[len(melody)]
        for note_index, (onset, midi) in enumerate(zip(onsets, melody)):
            if note_index + 1 < len(onsets):
                duration_beats = onsets[note_index + 1] - onset - 0.06
            else:
                duration_beats = 2.15
            duration = duration_beats * BEAT
            # Stronger downbeats, gentle phrasing.
            velocity = 0.9 if onset in (0.0, 4.0) else 0.78
            if onset in (0.5, 1.5, 2.5, 3.5, 4.5):
                velocity *= 0.93
            note = guide_note(midi, duration, velocity, vibrato_delay=0.16 if duration > 0.45 else 0.3)
            add_mono(buf, note, line_start + onset * BEAT, 0.92, pan=0.0)
        # Outro bookkeeping: second and third repeat of hook uses full guide.
        lyrics_meta.append(
            {
                "start": round(line_start, 3),
                "end": round(line_start + 2 * BAR - 0.12, 3),
                "text": text,
            }
        )

    # Final wordless tag over the outro bars 32-33.
    for bar, phrase in ((32, [(69, 1.0), (72, 0.5), (74, 0.5), (76, 1.0), (74, 0.9)]), (33, [(72, 0.8), (69, 1.8)])):
        cursor = 0.0
        for midi, beats in phrase:
            note = guide_note(midi, beats * BEAT * 0.92, 0.48)
            add_mono(buf, note, bar * BAR + cursor, 0.72)
            cursor += beats

    # A touch of plate-style echo for karaoke sparkle.
    delay = int(0.23 * SR)
    dry = buf.copy()
    buf[:, delay:] += dry[:, :-delay] * 0.17
    buf = highpass(buf, 180, 2)
    return rms_normalise(buf, -19.5, 0.92), lyrics_meta


# ---------------------------------------------------------------------------
# Assemble, encode, publish
# ---------------------------------------------------------------------------

COVER_SVG = """<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900" viewBox="0 0 900 900">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#1a0b46"/><stop offset="0.55" stop-color="#32106b"/><stop offset="1" stop-color="#0c0524"/>
    </linearGradient>
    <linearGradient id="sun" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffe36a"/><stop offset="0.5" stop-color="#ff8a3d"/><stop offset="1" stop-color="#ff2e88"/>
    </linearGradient>
    <linearGradient id="ink" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#22e3ff"/><stop offset="0.5" stop-color="#ff5fb7"/><stop offset="1" stop-color="#ffd23f"/>
    </linearGradient>
    <pattern id="grid" width="56" height="56" patternUnits="userSpaceOnUse">
      <path d="M56 0H0V56" fill="none" stroke="#ff5fb7" stroke-opacity=".22" stroke-width="2"/>
    </pattern>
  </defs>
  <rect width="900" height="900" fill="url(#bg)"/>
  <circle cx="450" cy="330" r="230" fill="url(#sun)" opacity=".95"/>
  <g fill="#1a0b46">
    <rect x="220" y="378" width="460" height="20" rx="10"/><rect x="220" y="414" width="460" height="30" rx="15"/>
    <rect x="220" y="460" width="460" height="40" rx="20"/><rect x="220" y="516" width="460" height="52" rx="26"/>
  </g>
  <path d="M0 560 L900 470 L900 900 L0 900 Z" fill="#12062e" opacity=".92"/>
  <path d="M0 560 L900 470 L900 900 L0 900 Z" fill="url(#grid)"/>
  <g opacity=".9">
    <rect x="66" y="64" width="252" height="58" rx="29" fill="#ff2e88"/>
    <text x="192" y="103" text-anchor="middle" font-family="Kanit, 'Noto Sans Thai', sans-serif" font-weight="800" font-size="30" fill="#fff">ORIGINAL DEMO</text>
  </g>
  <text x="66" y="238" font-family="Kanit, 'Noto Sans Thai', sans-serif" font-weight="900" font-size="112" fill="#ffd23f" stroke="#1a0b46" stroke-width="14" paint-order="stroke">สาวนาทีทอง</text>
  <text x="70" y="302" font-family="Kanit, 'Noto Sans Thai', sans-serif" font-weight="600" font-size="38" fill="#fff6e5">เดโมต้นฉบับ • ไมค์ทอง 90</text>
  <g transform="translate(600 610) rotate(-8)">
    <rect x="0" y="0" width="240" height="74" rx="18" fill="#ffd23f"/>
    <text x="120" y="51" text-anchor="middle" font-family="Kanit, 'Noto Sans Thai', sans-serif" font-weight="900" font-size="42" fill="#1a0b46">VCD • 90s</text>
  </g>
  <g transform="translate(66 646)">
    <text x="0" y="0" font-family="Kanit, 'Noto Sans Thai', sans-serif" font-weight="800" font-size="46" fill="url(#ink)">ไมค์ทอง 90</text>
    <text x="0" y="58" font-family="Kanit, 'Noto Sans Thai', sans-serif" font-weight="500" font-size="31" fill="#cbbcff">คาราโอเกะไทย สไตล์วิดีโอซีดี</text>
    <text x="0" y="112" font-family="Kanit, 'Noto Sans Thai', sans-serif" font-weight="500" font-size="26" fill="#8f7dd6">เสียงสังเคราะห์ต้นฉบับ • 6 แทร็กแยกชิ้น</text>
  </g>
  <g fill="#22e3ff">
    <circle cx="790" cy="124" r="10"/><circle cx="834" cy="186" r="6"/><circle cx="736" cy="72" r="5"/>
  </g>
</svg>
"""


def encode_mp3(wav_path: Path, mp3_path: Path, ffmpeg: str) -> None:
    result = subprocess.run(
        [ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(wav_path), "-codec:a", "libmp3lame", "-b:a", "160k", "-ar", str(SR), str(mp3_path)],
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise RuntimeError(f"ffmpeg failed: {result.stderr}")


def find_ffmpeg() -> str:
    import shutil as _shutil

    env_path = __import__("os").environ.get("FFMPEG_PATH")
    if env_path and Path(env_path).exists():
        return env_path
    found = _shutil.which("ffmpeg")
    if found:
        return found
    for candidate in sorted((ROOT_DIR / ".tools").glob("ffmpeg/**/bin/ffmpeg.exe")):
        return str(candidate)
    raise RuntimeError("ไม่พบ ffmpeg — ติดตั้ง ffmpeg หรือรัน scripts/setup")


def compute_energy(stems: dict[str, np.ndarray], rate: int = 4) -> dict[str, list[float]]:
    window = SR // rate
    raw: dict[str, np.ndarray] = {}
    for name, wave in stems.items():
        mono = wave.mean(axis=0)
        count = int(math.ceil(len(mono) / window))
        values = np.zeros(count, dtype=np.float64)
        for i in range(count):
            chunk = mono[i * window : (i + 1) * window]
            if len(chunk):
                values[i] = math.sqrt(float(np.mean(chunk * chunk)))
        raw[name] = values
    peak = max(float(np.percentile(values, 99.5)) for values in raw.values()) or 1.0
    return {name: [round(float(min(1.0, math.sqrt(v / peak))), 3) for v in values] for name, values in raw.items()}


def main() -> None:
    started = time.time()
    ffmpeg = find_ffmpeg()
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    stems_dir = OUT_DIR / "stems"
    stems_dir.mkdir(parents=True, exist_ok=True)

    print("Synthesising stems…")
    drums = build_drums()
    bass = build_bass()
    piano = build_piano()
    guitar = build_guitar()
    other = build_other()
    vocals, lyrics = build_vocals()
    stems = {"vocals": vocals, "drums": drums, "bass": bass, "guitar": guitar, "piano": piano, "other": other}

    # Write WAV -> MP3 and check for clipping / silence.
    for name, wave in stems.items():
        peak = float(np.max(np.abs(wave)))
        rms = float(np.sqrt(np.mean(np.square(wave))))
        print(f"  {name:7s} peak={peak:.3f} rms={20 * math.log10(max(rms, 1e-9)):.1f} dBFS")
        wav = TMP_DIR / f"{name}.wav"
        sf.write(str(wav), np.clip(wave.T, -1.0, 1.0).astype(np.float32), SR, subtype="PCM_16")
        encode_mp3(wav, stems_dir / f"{name}.mp3", ffmpeg)
        wav.unlink(missing_ok=True)

    # Verify the sum doesn't go wildly over full-scale (the app has a limiter too).
    mix = sum(stems.values())
    print(f"  full mix peak={float(np.max(np.abs(mix))):.3f} rms={20 * math.log10(max(float(np.sqrt(np.mean(mix ** 2))), 1e-9)):.1f} dBFS")

    energy = compute_energy(stems)
    duration = round(N / SR, 3)
    meta = {
        "id": "demo",
        "source": "demo",
        "demo": True,
        "title": "สาวนาทีทอง (เดโมต้นฉบับ)",
        "rawTitle": "สาวนาทีทอง (เดโมต้นฉบับ)",
        "artist": "วงไมค์ทอง 90",
        "channel": "ไมค์ทอง 90 ออริจินัล",
        "duration": duration,
        "thumbnail": "/media/demo/cover.svg",
        "sourceUrl": None,
        "stems": {name: f"/media/demo/stems/{name}.mp3" for name in STEMS},
        "energy": energy,
        "energyRate": 4,
        "sampleRate": SR,
        "lyrics": lyrics,
        "lyricsSource": "original-demo",
        "lyricsLanguage": "th",
        "hasLyrics": True,
        "createdAt": 1767225600.0,
        "readyAt": "2026-01-01T00:00:00+00:00",
        "model": "original-synth-demo",
        "bpm": BPM,
        "key": "A minor",
        "description": "เพลงเดโมต้นฉบับสังเคราะห์ใหม่ทั้งหมด ไว้สาธิตการตัดเสียงร้อง ปรับคีย์ และมิกเซอร์ 6 แทร็ก",
    }
    (OUT_DIR / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT_DIR / "cover.svg").write_text(COVER_SVG, encoding="utf-8")
    total_bytes = sum(path.stat().st_size for path in OUT_DIR.rglob("*") if path.is_file())
    print(f"Done in {time.time() - started:.1f}s → {OUT_DIR} ({total_bytes / 1_600_000:.1f} MB)")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # pragma: no cover
        print(f"ERROR: {error}", file=sys.stderr)
        raise
