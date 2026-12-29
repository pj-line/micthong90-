import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Captions,
  Maximize2,
  MicOff,
  MicVocal,
  Minimize2,
  Minus,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
} from "lucide-react";
import { api, ApiError } from "../api";
import { KaraokeEngine } from "../audio/engine";
import {
  DEFAULT_MUTED,
  DEFAULT_VOLUMES,
  MAX_SEMITONES,
  MIN_SEMITONES,
  STEM_BY_ID,
  formatTime,
  isStemAudible,
  keyLabel,
  type Preset,
  type StemMuted,
  type StemVolumes,
} from "../audio/mixer";
import type { StemId, Track } from "../types";
import { Logo } from "../components/Logo";
import { LyricsStage } from "../components/LyricsStage";
import { Mixer } from "../components/Mixer";
import { LyricsModal, type LyricsTransport } from "../components/LyricsModal";

interface PlayerProps {
  id: string;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

const MASTER_KEY = "mt90_master_volume";
const OFFSET_KEY = "mt90_lyric_offset";

function readStoredNumber(key: string, fallback: number, min: number, max: number): number {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    const value = Number(raw);
    if (!Number.isFinite(value)) return fallback;
    return Math.max(min, Math.min(max, value));
  } catch {
    return fallback;
  }
}

function writeStoredNumber(key: string, value: number): void {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // private mode / storage unavailable
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function Player({ id, navigate }: PlayerProps) {
  const [track, setTrack] = useState<Track | null>(null);
  const [fetchingTrack, setFetchingTrack] = useState(true);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [fetchNonce, setFetchNonce] = useState(0);

  const [audioNonce, setAudioNonce] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [loadStemLabel, setLoadStemLabel] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);

  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const [semitones, setSemitones] = useState(0);
  const [volumes, setVolumes] = useState<StemVolumes>({ ...DEFAULT_VOLUMES });
  const [muted, setMuted] = useState<StemMuted>({ ...DEFAULT_MUTED });
  const [solo, setSolo] = useState<StemId | null>(null);
  const [master, setMaster] = useState(() => readStoredNumber(MASTER_KEY, 80, 0, 100));
  const [lyricOffset, setLyricOffset] = useState(0);

  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const engineRef = useRef<KaraokeEngine | null>(null);
  const toastTimer = useRef<number | null>(null);
  const lyricsOpenRef = useRef(lyricsOpen);
  lyricsOpenRef.current = lyricsOpen;
  const timeRef = useRef(time);
  timeRef.current = time;

  const volumesRef = useRef(volumes);
  volumesRef.current = volumes;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const soloRef = useRef(solo);
  soloRef.current = solo;
  const semitonesRef = useRef(semitones);
  semitonesRef.current = semitones;
  const masterRef = useRef(master);
  masterRef.current = master;

  const canFullscreen = typeof document !== "undefined" && Boolean(document.documentElement.requestFullscreen);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    };
  }, []);

  // ------------------------------------------------------------------
  // Fetch track metadata
  // ------------------------------------------------------------------
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setFetchingTrack(true);
    setTrackError(null);
    setLoaded(false);
    setPlaying(false);
    setEnded(false);
    setTime(0);
    api
      .getTrack(id, controller.signal)
      .then((meta) => {
        if (cancelled) return;
        setTrack(meta);
        setDuration(meta.duration || 0);
        setSemitones(0);
        setVolumes({ ...DEFAULT_VOLUMES });
        setMuted({ ...DEFAULT_MUTED });
        setSolo(null);
        setLyricOffset(readStoredNumber(`${OFFSET_KEY}_${id}`, 0, -5, 5));
        setLoadError(null);
        setLoadProgress(0);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (error instanceof ApiError && error.status === 404) {
          setTrackError("ไม่พบเพลงนี้ในห้องเพลง อาจถูกลบไปแล้ว หรือลิงก์ไม่ถูกต้อง");
        } else if (error instanceof ApiError && error.status === 409) {
          setTrackError("เพลงนี้ยังแยกเสียงไม่เสร็จ — กลับไปที่หน้าประมวลผลแล้วรอสักครู่นะครับ");
        } else {
          setTrackError(error instanceof Error ? error.message : "โหลดข้อมูลเพลงไม่สำเร็จ");
        }
      })
      .finally(() => {
        if (!cancelled) setFetchingTrack(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [id, fetchNonce]);

  // ------------------------------------------------------------------
  // Load audio stems + SoundTouch worklet
  // ------------------------------------------------------------------
  useEffect(() => {
    const currentTrack = track;
    if (!currentTrack) return;
    let cancelled = false;
    setLoaded(false);
    setLoadError(null);
    setLoadProgress(0);
    setLoadStemLabel("");
    setPlaying(false);
    setEnded(false);

    const engine = new KaraokeEngine({
      onTick: (nextTime) => {
        if (!cancelled) setTime(nextTime);
      },
      onState: (nextPlaying, nextEnded) => {
        if (cancelled) return;
        setPlaying(nextPlaying);
        setEnded(nextEnded);
      },
    });
    engineRef.current = engine;
    engine.setMasterVolume(masterRef.current);
    engine.applyMixer(volumesRef.current, mutedRef.current, soloRef.current);
    engine.setSemitones(semitonesRef.current);

    engine
      .load(currentTrack.stems, (done, total, stem) => {
        if (cancelled) return;
        setLoadProgress(Math.round((done / total) * 100));
        setLoadStemLabel(STEM_BY_ID[stem]?.name ?? stem);
      })
      .then(() => {
        if (cancelled) return;
        setDuration((previous) => (engine.duration && Math.abs(engine.duration - previous) > 0.05 ? engine.duration : previous || engine.duration));
        engine.applyMixer(volumesRef.current, mutedRef.current, soloRef.current);
        engine.setSemitones(semitonesRef.current);
        engine.setMasterVolume(masterRef.current);
        setLoaded(true);
      })
      .catch((error) => {
        if (cancelled) return;
        setLoadError(error instanceof Error ? error.message : "โหลดไฟล์เสียงไม่สำเร็จ");
        setLoaded(false);
        void engine.close();
        if (engineRef.current === engine) engineRef.current = null;
      });

    return () => {
      cancelled = true;
      if (engineRef.current === engine) engineRef.current = null;
      void engine.close();
    };
  }, [track?.id, audioNonce]); // eslint-disable-line react-hooks/exhaustive-deps

  // ------------------------------------------------------------------
  // Page title + fullscreen + wake lock + keyboard shortcuts
  // ------------------------------------------------------------------
  useEffect(() => {
    const previous = document.title;
    document.title = track ? `${track.title} — ไมค์ทอง 90` : "ไมค์ทอง 90 — คาราโอเกะไทยยุค 90";
    return () => {
      document.title = previous || "ไมค์ทอง 90 — คาราโอเกะไทยยุค 90";
    };
  }, [track]);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    type Sentinel = { release: () => Promise<void> };
    const nav = navigator as unknown as { wakeLock?: { request: (type: "screen") => Promise<Sentinel> } };
    let sentinel: Sentinel | null = null;
    let cancelled = false;
    const request = async () => {
      if (!playing || !nav.wakeLock || document.visibilityState !== "visible" || sentinel) return;
      try {
        const lock = await nav.wakeLock.request("screen");
        if (cancelled) {
          void lock.release().catch(() => undefined);
          return;
        }
        sentinel = lock;
      } catch {
        // Wake Lock is best-effort only.
      }
    };
    if (playing) void request();
    const onVisibility = () => {
      if (document.visibilityState === "visible" && playing) void request();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (sentinel) {
        const lock = sentinel;
        sentinel = null;
        void lock.release().catch(() => undefined);
      }
    };
  }, [playing]);

  // ------------------------------------------------------------------
  // Actions
  // ------------------------------------------------------------------
  const handlePlayPause = () => {
    const engine = engineRef.current;
    if (!engine || !loaded) return;
    if (playing) {
      engine.pause();
      return;
    }
    const start = ended || time >= duration - 0.08 ? 0 : time;
    if (start === 0) setEnded(false);
    engine.play(start);
  };

  const handleReplay = () => {
    const engine = engineRef.current;
    if (!engine || !loaded) return;
    setEnded(false);
    setTime(0);
    engine.play(0);
  };

  const handleSeek = (value: number) => {
    const engine = engineRef.current;
    if (!engine || !loaded) return;
    const target = clamp(value, 0, duration);
    engine.seek(target);
    setTime(target);
    if (target < duration - 0.08) setEnded(false);
  };

  const seekBy = (delta: number) => {
    handleSeek(time + delta);
  };

  const changeSemitones = (delta: number) => {
    const current = semitonesRef.current;
    const next = clamp(current + delta, MIN_SEMITONES, MAX_SEMITONES);
    if (next === current) return;
    setSemitones(next);
    engineRef.current?.setSemitones(next);
  };

  const toggleGuideVocal = () => {
    const engine = engineRef.current;
    const currentVolumes = volumesRef.current;
    const currentMuted = mutedRef.current;
    const currentSolo = soloRef.current;
    const audible = isStemAudible("vocals", currentVolumes, currentMuted, currentSolo);
    if (audible) {
      const nextVolumes = { ...currentVolumes, vocals: 0 };
      setVolumes(nextVolumes);
      engine?.applyMixer(nextVolumes, currentMuted, currentSolo);
      showToast("ตัดเสียงร้องนำออกแล้ว — ถึงเวลาของคุณ!");
      return;
    }
    const nextMuted: StemMuted = { ...currentMuted, vocals: false };
    const nextSolo = currentSolo === "vocals" ? "vocals" : null;
    const nextVolumes: StemVolumes = { ...currentVolumes, vocals: currentVolumes.vocals > 0 ? currentVolumes.vocals : 100 };
    setVolumes(nextVolumes);
    setMuted(nextMuted);
    setSolo(nextSolo);
    engine?.applyMixer(nextVolumes, nextMuted, nextSolo);
    showToast("เปิดเสียงร้องนำแล้ว — ฟังทำนองก่อนได้เลย");
  };

  const handleVolume = (stem: StemId, value: number) => {
    const nextVolumes = { ...volumes, [stem]: value };
    let nextMuted = muted;
    if (value > 0 && muted[stem]) {
      nextMuted = { ...muted, [stem]: false };
      setMuted(nextMuted);
    }
    setVolumes(nextVolumes);
    engineRef.current?.applyMixer(nextVolumes, nextMuted, solo);
  };

  const handleToggleMute = (stem: StemId) => {
    const nextMuted = { ...muted, [stem]: !muted[stem] };
    setMuted(nextMuted);
    engineRef.current?.applyMixer(volumes, nextMuted, solo);
  };

  const handleToggleSolo = (stem: StemId) => {
    const nextSolo = solo === stem ? null : stem;
    setSolo(nextSolo);
    engineRef.current?.applyMixer(volumes, muted, nextSolo);
  };

  const handlePreset = (preset: Preset) => {
    const nextVolumes = { ...preset.volumes };
    const nextMuted = { ...DEFAULT_MUTED };
    setVolumes(nextVolumes);
    setMuted(nextMuted);
    setSolo(null);
    engineRef.current?.applyMixer(nextVolumes, nextMuted, null);
    showToast(`ชุดมิกซ์ “${preset.label}” — ${preset.description}`);
  };

  const handleMaster = (value: number) => {
    setMaster(value);
    writeStoredNumber(MASTER_KEY, value);
    engineRef.current?.setMasterVolume(value);
  };

  const handleOffset = (delta: number) => {
    const next = clamp(Math.round((lyricOffset + delta) * 100) / 100, -5, 5);
    setLyricOffset(next);
    if (track) writeStoredNumber(`${OFFSET_KEY}_${track.id}`, next);
  };

  const handleOffsetReset = () => {
    setLyricOffset(0);
    if (track) writeStoredNumber(`${OFFSET_KEY}_${track.id}`, 0);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
      else await document.exitFullscreen();
    } catch {
      showToast("เบราว์เซอร์นี้ไม่รองรับโหมดเต็มหน้าจอ");
    }
  };

  const handleLyricsSaved = useCallback(
    (updated: Track, message: string) => {
      setTrack(updated);
      setLyricsOpen(false);
      showToast(message);
    },
    [showToast],
  );
  const closeLyrics = useCallback(() => setLyricsOpen(false), []);

  const actionsRef = useRef({
    togglePlay: handlePlayPause,
    seekBy,
    changeSemitones,
    toggleGuideVocal,
    toggleFullscreen,
  });
  actionsRef.current = {
    togglePlay: handlePlayPause,
    seekBy,
    changeSemitones,
    toggleGuideVocal,
    toggleFullscreen,
  };

  // Stable transport for the lyrics editor modal: it reads the playhead via a
  // ref and calls the latest handlers, so opening the modal never re-renders
  // it on every playback tick.
  const lyricsTransport = useMemo<LyricsTransport>(
    () => ({
      getTime: () => timeRef.current,
      togglePlay: () => actionsRef.current.togglePlay(),
      seekBy: (delta) => actionsRef.current.seekBy(delta),
    }),
    [],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      if (lyricsOpenRef.current) return;
      const actions = actionsRef.current;
      switch (event.code) {
        case "Space":
          if (target && (target.tagName === "BUTTON" || target.tagName === "A")) return;
          event.preventDefault();
          actions.togglePlay();
          break;
        case "ArrowLeft":
          event.preventDefault();
          actions.seekBy(-5);
          break;
        case "ArrowRight":
          event.preventDefault();
          actions.seekBy(5);
          break;
        case "ArrowUp":
          event.preventDefault();
          actions.changeSemitones(1);
          break;
        case "ArrowDown":
          event.preventDefault();
          actions.changeSemitones(-1);
          break;
        case "KeyM":
          actions.toggleGuideVocal();
          break;
        case "KeyF":
          void actions.toggleFullscreen();
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // ------------------------------------------------------------------
  // Derived values
  // ------------------------------------------------------------------
  const guideAudible = isStemAudible("vocals", volumes, muted, solo);
  const keyInfo = useMemo(() => keyLabel(semitones), [semitones]);
  const progressPercent = duration > 0 ? clamp((time / duration) * 100, 0, 100) : 0;
  const timelineStyle = { "--pct": `${progressPercent.toFixed(2)}%` } as CSSProperties;

  const loadingTitle = track?.title || "กำลังเปิดห้องอัด...";

  const goHome = () => navigate("/");

  // ------------------------------------------------------------------
  // Render: metadata / audio loading / errors
  // ------------------------------------------------------------------
  if (fetchingTrack || !track) {
    return (
      <div className="player-screen">
        <header className="player-top player-top--state">
          <button type="button" className="top-back" onClick={goHome} aria-label="กลับหน้าแรก">
            <ArrowLeft size={18} />
          </button>
          <Logo small />
        </header>
        <div className="player-state">
          {trackError ? (
            <>
              <span className="state-icon state-icon--error">
                <AlertCircle size={32} />
              </span>
              <p className="eyebrow">PLAYER OFFLINE</p>
              <h1>เข้าเวทีไม่ได้</h1>
              <p>{trackError}</p>
              <div className="state-actions">
                <button type="button" className="btn btn-primary" onClick={() => setFetchNonce((value) => value + 1)}>
                  <RefreshCw size={18} /> ลองอีกครั้ง
                </button>
                <button type="button" className="btn btn-ghost" onClick={goHome}>
                  <ArrowLeft size={18} /> กลับหน้าแรก
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="vinyl-spinner" aria-hidden="true">
                <span />
              </div>
              <p className="eyebrow">OPENING THE STAGE</p>
              <h1>กำลังเปิดห้องอัด...</h1>
              <p>เตรียมเวทีคาราโอเกะของคุณ</p>
            </>
          )}
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="player-screen">
        <header className="player-top player-top--state">
          <button type="button" className="top-back" onClick={goHome} aria-label="กลับหน้าแรก">
            <ArrowLeft size={18} />
          </button>
          <Logo small />
        </header>
        <div className="player-state">
          <span className="state-icon state-icon--error">
            <AlertCircle size={32} />
          </span>
          <p className="eyebrow">AUDIO LOAD ERROR</p>
          <h1>โหลดเสียงไม่สำเร็จ</h1>
          <p>{loadError}</p>
          <div className="state-actions">
            <button type="button" className="btn btn-primary" onClick={() => setAudioNonce((value) => value + 1)}>
              <RefreshCw size={18} /> โหลดอีกครั้ง
            </button>
            <button type="button" className="btn btn-ghost" onClick={goHome}>
              <ArrowLeft size={18} /> เลือกเพลงอื่น
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="player-screen">
        <header className="player-top player-top--state">
          <button type="button" className="top-back" onClick={goHome} aria-label="กลับหน้าแรก">
            <ArrowLeft size={18} />
          </button>
          <Logo small />
        </header>
        <div className="player-state player-state--loading">
          <div className="vinyl-spinner" aria-hidden="true">
            <span />
          </div>
          <p className="eyebrow">TUNING THE MIC</p>
          <h1>{loadingTitle}</h1>
          <p className="state-artist">{track.artist}</p>
          <div className="loading-rail" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={loadProgress}>
            <span style={{ width: `${loadProgress}%` }} />
          </div>
          <p className="loading-caption">
            {loadStemLabel ? `กำลังโหลดแทร็ก: ${loadStemLabel}` : "กำลังเตรียมเสียงหกแทร็ก..."} <strong>{loadProgress}%</strong>
          </p>
          <p className="loading-note">ครั้งแรกอาจใช้เวลาสักครู่ เพราะต้องถอดรหัสเสียงทั้ง 6 แทร็กเข้าสู่เบราว์เซอร์</p>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------------
  // Render: main player
  // ------------------------------------------------------------------
  return (
    <div className="player-screen">
      <header className="player-top">
        <div className="player-top-left">
          <button type="button" className="top-back" onClick={goHome} aria-label="กลับหน้าแรก" title="กลับหน้าแรก">
            <ArrowLeft size={18} />
          </button>
          <Logo small />
        </div>
        <div className="player-top-center">
          <strong>{track.title}</strong>
          <span>{track.artist}</span>
        </div>
        <div className="player-top-right">
          {canFullscreen && (
            <button type="button" className="top-icon-btn" onClick={() => void toggleFullscreen()} title={isFullscreen ? "ออกจากโหมดเต็มหน้าจอ" : "เต็มหน้าจอ"}>
              {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
              <span>{isFullscreen ? "ย่อจอ" : "เต็มจอ"}</span>
            </button>
          )}
          <button type="button" className="top-icon-btn top-icon-btn--accent" onClick={() => setLyricsOpen(true)} title="แก้ไข / เพิ่มเนื้อร้อง">
            <Captions size={18} />
            <span>เนื้อร้อง</span>
          </button>
        </div>
      </header>

      <main className="player-layout">
        <section className="stage-col" aria-label="เวทีร้องเพลง">
          <LyricsStage
            track={track}
            time={time}
            playing={playing}
            ended={ended}
            offset={lyricOffset}
            onOpenLyrics={() => setLyricsOpen(true)}
            onReplay={handleReplay}
            onHome={goHome}
          />

          <div className="transport-card">
            <div className="timeline-row">
              <span className="time-label">{formatTime(time)}</span>
              <input
                className="range timeline-range"
                type="range"
                min={0}
                max={Math.max(duration, 0.1)}
                step={0.05}
                value={Math.min(time, duration)}
                onChange={(event) => handleSeek(Number(event.target.value))}
                style={timelineStyle}
                aria-label="แถบเวลาเพลง"
              />
              <span className="time-label">{formatTime(duration)}</span>
            </div>

            <div className="transport-row">
              <div className="transport-side">
                <button type="button" className="skip-btn" onClick={() => seekBy(-5)} aria-label="ย้อนกลับ 5 วินาที" title="ย้อนกลับ 5 วินาที">
                  <RotateCcw size={22} />
                  <span>5</span>
                </button>
                <button
                  type="button"
                  className={`play-btn ${playing ? "is-playing" : ""}`}
                  onClick={handlePlayPause}
                  aria-label={playing ? "หยุดชั่วคราว" : ended ? "เล่นอีกครั้ง" : "เล่น"}
                  title={playing ? "หยุดชั่วคราว (Space)" : "เล่น (Space)"}
                >
                  {playing ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" />}
                </button>
                <button type="button" className="skip-btn" onClick={() => seekBy(5)} aria-label="ไปข้างหน้า 5 วินาที" title="ไปข้างหน้า 5 วินาที">
                  <RotateCw size={22} />
                  <span>5</span>
                </button>
              </div>

              <button
                type="button"
                className={`guide-btn ${guideAudible ? "is-on" : ""}`}
                onClick={toggleGuideVocal}
                aria-pressed={guideAudible}
                title="ตัด/เปิดเสียงร้องนำ (M)"
              >
                {guideAudible ? <MicVocal size={20} /> : <MicOff size={20} />}
                <span>
                  <strong>{guideAudible ? "เสียงร้องนำ: เปิด" : "เสียงร้องนำ: ตัดออก"}</strong>
                  <small>{guideAudible ? "แตะเพื่อตัดเสียงร้อง" : "แตะเพื่อเปิดเสียงร้องนำ"}</small>
                </span>
              </button>
            </div>

            <div className="keybar">
              <div className="keybar-label">
                <span className="keybar-ico" aria-hidden="true">
                  <SlidersHorizontal size={18} />
                </span>
                <div>
                  <strong>คีย์เพลง</strong>
                  <small>{keyInfo.hint}</small>
                </div>
              </div>
              <div className="key-controls" role="group" aria-label="ปรับคีย์เพลง">
                <button
                  type="button"
                  className="key-btn"
                  onClick={() => changeSemitones(-1)}
                  disabled={semitones <= MIN_SEMITONES}
                  aria-label="ลดคีย์ลงครึ่งเสียง"
                  title="ลดคีย์ลง 1 ครึ่งเสียง (↓)"
                >
                  <Minus size={20} />
                </button>
                <div className={`key-display ${semitones !== 0 ? "is-changed" : ""}`} aria-live="polite">
                  <strong>{keyInfo.title}</strong>
                  <small>{semitones === 0 ? "SEMITONE 0" : `${semitones > 0 ? "+" : ""}${semitones} SEMITONES`}</small>
                </div>
                <button
                  type="button"
                  className="key-btn"
                  onClick={() => changeSemitones(1)}
                  disabled={semitones >= MAX_SEMITONES}
                  aria-label="เพิ่มคีย์ขึ้นครึ่งเสียง"
                  title="เพิ่มคีย์ขึ้น 1 ครึ่งเสียง (↑)"
                >
                  <Plus size={20} />
                </button>
                <button type="button" className="key-reset" onClick={() => changeSemitones(-semitones)} disabled={semitones === 0} title="รีเซ็ตคีย์กลับเสียงเดิม">
                  <RotateCcw size={15} /> รีเซ็ต
                </button>
              </div>
            </div>

            <p className="shortcut-hint">
              คีย์ลัด: <kbd>Space</kbd> เล่น/หยุด · <kbd>←</kbd> <kbd>→</kbd> เลื่อน 5 วินาที · <kbd>↑</kbd> <kbd>↓</kbd> ปรับคีย์ · <kbd>M</kbd> ตัด/เปิดเสียงร้องนำ
            </p>
          </div>
        </section>

        <aside className="mixer-col" aria-label="แผงควบคุมเสียง">
          <Mixer
            track={track}
            time={time}
            playing={playing}
            volumes={volumes}
            muted={muted}
            solo={solo}
            master={master}
            offset={lyricOffset}
            onVolume={handleVolume}
            onToggleMute={handleToggleMute}
            onToggleSolo={handleToggleSolo}
            onPreset={handlePreset}
            onMaster={handleMaster}
            onOffset={handleOffset}
            onOffsetReset={handleOffsetReset}
          />
        </aside>
      </main>

      {lyricsOpen && (
        <LyricsModal
          track={track}
          transport={lyricsTransport}
          ready={loaded}
          playing={playing}
          onClose={closeLyrics}
          onSaved={handleLyricsSaved}
        />
      )}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
