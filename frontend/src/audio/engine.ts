import { SoundTouchNode } from "@soundtouchjs/audio-worklet";
import processorUrl from "@soundtouchjs/audio-worklet/processor?url";
import { mediaUrl } from "../api";
import { STEM_IDS, type StemId } from "../types";

export interface EngineCallbacks {
  onTick: (time: number) => void;
  onState: (playing: boolean, ended: boolean) => void;
}

type MixerState = {
  volumes: Record<StemId, number>;
  muted: Record<StemId, boolean>;
  solo: StemId | null;
};

type AudioContextCtor = typeof AudioContext;

/**
 * Fetch one stem with a few quick retries. Empty bodies (some browsers surface a
 * cancelled/204 response while a service worker is activating) and network
 * errors are retried; the caller handles decode failures by fetching again.
 */
async function fetchStem(url: string, onFail: (status: number | string) => void): Promise<ArrayBuffer | null> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    if (attempt > 0) await new Promise<void>((resolve) => window.setTimeout(resolve, 180 * attempt));
    try {
      const response = await fetch(url);
      if (!response.ok) {
        onFail(response.status);
        continue;
      }
      const raw = await response.arrayBuffer();
      if (raw.byteLength === 0) {
        onFail(204);
        continue;
      }
      return raw;
    } catch {
      onFail("network");
    }
  }
  return null;
}

function getAudioContextCtor(): AudioContextCtor | null {
  const scope = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

/**
 * Six-stem Web Audio engine.
 *
 * Graph: AudioBufferSource × 6 → stem GainNodes → session mix → SoundTouchNode
 * (real-time pitch shifting, tempo preserved) → master gain → limiter → output.
 * A fresh SoundTouch worklet is created per playback session so pause/seek never
 * leaves stale processed audio behind.
 */
export class KaraokeEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private buffers = new Map<StemId, AudioBuffer>();
  private mixNode: GainNode | null = null;
  private stNode: SoundTouchNode | null = null;
  private sources: AudioBufferSourceNode[] = [];
  private sessionGains = new Map<StemId, GainNode>();
  private sessionStartCtx = 0;
  private sessionOffset = 0;
  private position = 0;
  private rafId: number | null = null;
  private lastTickEmit = 0;
  private mixer: MixerState = {
    volumes: { vocals: 0, drums: 100, bass: 100, guitar: 100, piano: 100, other: 100 },
    muted: { vocals: false, drums: false, bass: false, guitar: false, piano: false, other: false },
    solo: null,
  };
  private semitones = 0;
  private masterVolume = 80;
  loaded = false;
  duration = 0;
  playing = false;
  ended = false;

  constructor(private callbacks: EngineCallbacks) {}

  async load(stems: Record<StemId, string>, onProgress?: (done: number, total: number, stem: StemId) => void): Promise<void> {
    const Ctor = getAudioContextCtor();
    if (!Ctor) throw new Error("เบราว์เซอร์นี้ไม่รองรับ Web Audio กรุณาใช้ Chrome, Safari หรือ Edge เวอร์ชันใหม่");
    // Stems are 44.1 kHz MP3s. Decoding at 44.1 kHz avoids resampling to whatever
    // the output device advertises (96 kHz devices would otherwise double RAM use).
    let ctx: AudioContext;
    try {
      ctx = new Ctor({ latencyHint: "interactive", sampleRate: 44100 });
    } catch {
      ctx = new Ctor({ latencyHint: "interactive" });
    }
    this.ctx = ctx;

    if (!ctx.audioWorklet) {
      throw new Error("เบราว์เซอร์นี้ไม่รองรับ AudioWorklet สำหรับปรับคีย์แบบเรียลไทม์ กรุณาอัปเดตเบราว์เซอร์");
    }

    const master = ctx.createGain();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 6;
    limiter.ratio.value = 10;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.2;
    master.gain.value = this.masterGainValue();
    master.connect(limiter);
    limiter.connect(ctx.destination);
    this.masterGain = master;

    await SoundTouchNode.register(ctx, processorUrl);

    // Decode stems one at a time to keep peak memory reasonable on phones/tablets.
    for (let index = 0; index < STEM_IDS.length; index += 1) {
      const stem = STEM_IDS[index];
      let buffer: AudioBuffer | null = null;
      let lastStatus: number | string = 0;
      for (let attempt = 0; attempt < 3 && !buffer; attempt += 1) {
        if (attempt > 0) {
          // A service worker activating or a flaky mobile connection can drop a
          // large media request mid-flight; give it a moment and fetch again.
          await new Promise<void>((resolve) => window.setTimeout(resolve, 260 * attempt));
        }
        const raw = await fetchStem(mediaUrl(stems[stem]), (status) => {
          lastStatus = status;
        });
        if (!raw) continue;
        try {
          buffer = await ctx.decodeAudioData(raw);
        } catch {
          lastStatus = "decode";
        }
      }
      if (!buffer) {
        if (typeof lastStatus === "number") {
          throw new Error(`โหลดแทร็ก ${stem} ไม่สำเร็จ (HTTP ${lastStatus || "network"})`);
        }
        throw new Error(`ถอดรหัสเสียงแทร็ก ${stem} ไม่สำเร็จ`);
      }
      this.buffers.set(stem, buffer);
      this.duration = Math.max(this.duration, buffer.duration);
      onProgress?.(index + 1, STEM_IDS.length, stem);
    }
    this.loaded = true;
  }

  private masterGainValue(): number {
    // Leave headroom: stem sum can peak above 0 dBFS, limiter catches the rest.
    return Math.max(0.0001, (this.masterVolume / 100) * 0.82);
  }

  private computeStemGain(stem: StemId): number {
    const volume = Math.max(0, Math.min(100, this.mixer.volumes[stem] ?? 0)) / 100;
    if (this.mixer.solo) return this.mixer.solo === stem ? volume : 0;
    if (this.mixer.muted[stem]) return 0;
    return volume;
  }

  private emitMixerGains(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    for (const stem of STEM_IDS) {
      const gain = this.sessionGains.get(stem);
      if (gain) {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setTargetAtTime(this.computeStemGain(stem), ctx.currentTime, 0.018);
      }
    }
  }

  applyMixer(volumes: MixerState["volumes"], muted: MixerState["muted"], solo: StemId | null): void {
    this.mixer = { volumes: { ...volumes }, muted: { ...muted }, solo };
    this.emitMixerGains();
  }

  setMasterVolume(value: number): void {
    this.masterVolume = Math.max(0, Math.min(100, value));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(this.masterGainValue(), this.ctx.currentTime, 0.025);
    }
  }

  setSemitones(value: number): void {
    this.semitones = Math.max(-12, Math.min(12, value));
    if (this.ctx && this.stNode) {
      this.stNode.pitchSemitones.setTargetAtTime(this.semitones, this.ctx.currentTime, 0.02);
    }
  }

  getTime(): number {
    if (!this.ctx || !this.playing) return this.position;
    const elapsed = Math.max(0, this.ctx.currentTime - this.sessionStartCtx);
    return Math.min(this.duration, this.sessionOffset + elapsed);
  }

  private stopSession(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    for (const source of this.sources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // already stopped
      }
      try {
        source.disconnect();
      } catch {
        // ignore
      }
    }
    this.sources = [];
    for (const gain of this.sessionGains.values()) {
      try {
        gain.disconnect();
      } catch {
        // ignore
      }
    }
    this.sessionGains.clear();
    if (this.stNode) {
      try {
        this.stNode.disconnect();
      } catch {
        // ignore
      }
      this.stNode = null;
    }
    if (this.mixNode) {
      try {
        this.mixNode.disconnect();
      } catch {
        // ignore
      }
      this.mixNode = null;
    }
  }

  private startSession(offset: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.loaded) return;
    this.stopSession();
    const safeOffset = Math.max(0, Math.min(this.duration - 0.02, offset));

    const mix = ctx.createGain();
    mix.gain.value = 1;
    const stNode = new SoundTouchNode({ context: ctx });
    stNode.playbackRate.value = 1;
    stNode.pitch.value = 1;
    stNode.pitchSemitones.value = this.semitones;
    mix.connect(stNode);
    stNode.connect(this.masterGain);
    this.mixNode = mix;
    this.stNode = stNode;

    // Schedule slightly in the future so all six sources start in lockstep.
    const when = ctx.currentTime + 0.07;
    for (const stem of STEM_IDS) {
      const buffer = this.buffers.get(stem);
      if (!buffer) continue;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.playbackRate.value = 1;
      const gain = ctx.createGain();
      gain.gain.value = this.computeStemGain(stem);
      source.connect(gain);
      gain.connect(mix);
      const startAt = Math.min(safeOffset, Math.max(0, buffer.duration - 0.02));
      source.start(when, startAt);
      this.sources.push(source);
      this.sessionGains.set(stem, gain);
    }

    this.sessionStartCtx = when;
    this.sessionOffset = safeOffset;
    this.position = safeOffset;
    this.playing = true;
    this.ended = false;
    this.lastTickEmit = 0;
    this.callbacks.onState(true, false);
    this.callbacks.onTick(safeOffset);
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (): void => {
    if (!this.playing) return;
    const time = this.getTime();
    if (time >= this.duration - 0.035) {
      this.finishPlayback();
      return;
    }
    const now = performance.now();
    if (now - this.lastTickEmit >= 48) {
      this.lastTickEmit = now;
      this.callbacks.onTick(time);
    }
    this.rafId = requestAnimationFrame(this.tick);
  };

  private finishPlayback(): void {
    this.stopSession();
    this.position = this.duration;
    this.playing = false;
    this.ended = true;
    this.callbacks.onState(false, true);
    this.callbacks.onTick(this.duration);
  }

  play(from?: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.loaded) return;
    const start = typeof from === "number" ? from : this.ended ? 0 : this.position;
    void ctx.resume();
    this.startSession(start);
  }

  pause(): void {
    if (!this.playing) return;
    const time = this.getTime();
    this.stopSession();
    this.position = time;
    this.playing = false;
    this.callbacks.onState(false, this.ended);
    this.callbacks.onTick(time);
  }

  seek(time: number): void {
    if (!this.loaded) return;
    const target = Math.max(0, Math.min(this.duration, time));
    this.position = target;
    this.ended = false;
    if (this.playing) {
      this.startSession(target);
    } else {
      this.callbacks.onState(false, false);
      this.callbacks.onTick(target);
    }
  }

  async close(): Promise<void> {
    this.stopSession();
    this.playing = false;
    this.loaded = false;
    this.buffers.clear();
    const ctx = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    if (ctx) {
      try {
        await ctx.close();
      } catch {
        // already closed
      }
    }
  }
}
