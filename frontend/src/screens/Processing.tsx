import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeft, Check, LoaderCircle, MicVocal, RefreshCw, Sparkles } from "lucide-react";
import { api, ApiError, mediaUrl } from "../api";
import type { JobStatus } from "../types";
import { Logo } from "../components/Logo";
import { readPendingHint } from "./Home";

const STEPS = [
  { key: "fetch", label: "ดึงข้อมูลและเนื้อร้องจาก YouTube", sub: "ตรวจสอบวิดีโอและค้นหาคำบรรยาย", matches: ["queued", "fetching", "lyrics"] },
  { key: "download", label: "ดาวน์โหลดเสียงต้นฉบับ", sub: "บันทึกเสียงความละเอียดสูงจาก YouTube", matches: ["downloading"] },
  { key: "model", label: "โหลดโมเดลแยกเสียง AI", sub: "Demucs 6-stem (ครั้งแรกอาจใช้เวลาสักครู่)", matches: ["model"] },
  { key: "separate", label: "แยกเสียง 6 แทร็ก", sub: "เสียงร้อง • กลอง • เบส • กีตาร์ • เปียโน • อื่น ๆ", matches: ["separating"] },
  { key: "finish", label: "แปลงไฟล์และเตรียมเวที", sub: "เข้ารหัสเสียง วิเคราะห์จังหวะ และสร้างห้องเพลง", matches: ["encoding", "finalizing", "done"] },
];

const TIPS = [
  "เคล็ดลับ: กดปุ่ม “คาราโอเกะ” ในมิกเซอร์เพื่อตัดเสียงร้องนำออกในคลิกเดียว",
  "อยากฝึกร้องทำนอง? ลองเลื่อนสไลเดอร์ “เสียงร้องนำ” ไว้ที่ 30–50% แล้วค่อยตัดออกเมื่อมั่นใจ",
  "ปรับคีย์ได้ระหว่างเล่นโดยความเร็วเพลงไม่เปลี่ยน — ลองไล่ทีละครึ่งเสียงจาก 0 ไป +2 หรือ −2",
  "ถ้าเนื้อร้องจาก YouTube ขึ้นช้า/เร็วไม่ตรง ลองขยับ “เลื่อนเนื้อร้อง” ในแผงมิกเซอร์ได้ทีละ 0.25 วินาที",
  "บนคอมกด Space เพื่อเล่น/หยุด, ลูกศรซ้าย-ขวาเลื่อน 5 วินาที และลูกศรขึ้น-ลงปรับคีย์ได้เลย",
  "เสียงทุกแทร็กถูกแยกด้วย AI ในเซิร์ฟเวอร์ของคุณเอง ไม่ได้อัปโหลดไฟล์เสียงขึ้นคลาวด์บุคคลที่สาม",
];

const ORDER: Record<string, number> = {
  queued: 0,
  fetching: 0,
  lyrics: 0,
  downloading: 1,
  model: 2,
  separating: 3,
  encoding: 4,
  finalizing: 4,
  done: 5,
  failed: -1,
};

function stepIndex(step: string | undefined, status: string | undefined): number {
  if (status === "ready") return STEPS.length;
  if (status === "failed") return -1;
  return ORDER[step ?? "queued"] ?? 0;
}

interface ProcessingProps {
  id: string;
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

export function Processing({ id, navigate }: ProcessingProps) {
  const hint = useMemo(() => readPendingHint(id), [id]);
  const [status, setStatus] = useState<JobStatus | null>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [tipIndex, setTipIndex] = useState(0);
  const [pollNonce, setPollNonce] = useState(0);
  const timerRef = useRef<number | null>(null);

  const title = status?.title || status?.track?.title || hint?.title || "เพลงจาก YouTube";
  const artist = status?.artist || status?.track?.artist || hint?.artist || "YouTube";
  const thumb = status?.thumbnail || status?.track?.thumbnail || hint?.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

  useEffect(() => {
    const tipTimer = window.setInterval(() => setTipIndex((index) => (index + 1) % TIPS.length), 4200);
    return () => window.clearInterval(tipTimer);
  }, []);

  useEffect(() => {
    let cancelled = false;
    let finished = false;
    setPollError(null);

    const clearTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const poll = async () => {
      try {
        const next = await api.trackStatus(id);
        if (cancelled) return;
        setStatus(next);
        setPollError(null);
        if (next.status === "ready" && next.track) {
          finished = true;
          clearTimer();
          window.setTimeout(() => {
            if (!cancelled) navigate(`/play/${id}`, { replace: true });
          }, 650);
          return;
        }
        if (next.status === "failed") {
          finished = true;
          clearTimer();
          return;
        }
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
          setFatalError(error.message || "ไม่พบงานประมวลผลนี้");
          finished = true;
          clearTimer();
          return;
        }
        setPollError(error instanceof Error ? error.message : "เชื่อมต่อเซิร์ฟเวอร์ขาด ขอตรวจสอบอีกครั้ง...");
      }
      if (!cancelled && !finished) {
        timerRef.current = window.setTimeout(poll, 1150);
      }
    };

    void poll();
    return () => {
      cancelled = true;
      clearTimer();
    };
  }, [id, navigate, pollNonce]);

  const handleRetry = useCallback(async () => {
    if (retrying) return;
    setRetrying(true);
    setRetryError(null);
    try {
      const next = await api.addTrack(`https://www.youtube.com/watch?v=${id}`);
      setStatus(next);
      setFatalError(null);
      if (next.status === "ready") {
        navigate(`/play/${id}`, { replace: true });
      } else {
        setPollNonce((value) => value + 1);
      }
    } catch (error) {
      setRetryError(error instanceof Error ? error.message : "ลองใหม่ไม่สำเร็จ");
    } finally {
      setRetrying(false);
    }
  }, [id, navigate, retrying]);

  const currentStep = stepIndex(status?.step, status?.status);
  const failed = status?.status === "failed";
  const progress = Math.max(0, Math.min(100, status?.progress ?? (fatalError ? 0 : 4)));
  const ready = status?.status === "ready";
  const isQueued = status?.status === "queued";

  return (
    <div className="process-screen">
      <div className="process-bg" aria-hidden="true">
        <span className="bg-grid" />
        <span className="bg-glow bg-glow--pink" />
        <span className="bg-glow bg-glow--cyan" />
      </div>

      <header className="top-simple container">
        <Logo small onClick={() => navigate("/")} />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate("/")}>
          <ArrowLeft size={16} /> กลับหน้าแรก
        </button>
      </header>

      <main className="container process-wrap">
        <div className={`process-card ${failed || fatalError ? "process-card--error" : ""}`}>
          <div className="process-art">
            <div className="process-art-glow" aria-hidden="true" />
            <div className="process-cover">
              <img
                src={mediaUrl(thumb)}
                alt=""
                onError={(event) => {
                  if (id !== "demo") event.currentTarget.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
                }}
              />
              <span className="process-cover-scan" aria-hidden="true" />
              <span className="process-cover-badge">
                <span className="live-dot" /> {failed ? "PROCESS ERROR" : ready ? "STAGE READY" : "AI SEPARATING"}
              </span>
            </div>
            <div className="process-eq" aria-hidden="true">
              {Array.from({ length: 24 }).map((_, index) => (
                <span key={index} style={{ animationDelay: `${(index % 8) * 0.09}s`, height: `${26 + ((index * 13) % 58)}%` }} />
              ))}
            </div>
            <div className="process-song">
              <p className="process-song-label">กำลังทำเพลง</p>
              <h1>{title}</h1>
              <p className="process-song-artist">{artist}</p>
            </div>
          </div>

          <div className="process-info">
            {fatalError ? (
              <div className="process-message">
                <span className="process-icon process-icon--error">
                  <AlertTriangle size={28} />
                </span>
                <p className="eyebrow">LOST BACKSTAGE</p>
                <h2>ไม่พบงานประมวลผลนี้</h2>
                <p className="process-sub">{fatalError}</p>
                <p className="process-tip-text">
                  อาจเป็นเพราะเซิร์ฟเวอร์ถูกปิดหรือรีสตาร์ทระหว่างประมวลผล เพลงที่เสร็จแล้วจะยังอยู่ในห้องเพลง ส่วนเพลงนี้สามารถเริ่มใหม่ได้
                </p>
                <div className="process-actions">
                  <button type="button" className="btn btn-primary" onClick={() => void handleRetry()} disabled={retrying}>
                    {retrying ? <LoaderCircle size={18} className="spin" /> : <RefreshCw size={18} />} เริ่มประมวลผลใหม่
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => navigate("/")}>
                    <ArrowLeft size={18} /> กลับหน้าแรก
                  </button>
                </div>
                {retryError && <p className="inline-error">{retryError}</p>}
              </div>
            ) : failed ? (
              <div className="process-message">
                <span className="process-icon process-icon--error">
                  <AlertTriangle size={28} />
                </span>
                <p className="eyebrow">OOPS • SOMETHING SKIPPED</p>
                <h2>สะดุดกึก! ประมวลผลไม่สำเร็จ</h2>
                <p className="process-sub">{status?.error || "เกิดข้อผิดพลาดระหว่างเตรียมเพลง"}</p>
                {status?.detail && (
                  <details className="process-detail">
                    <summary>รายละเอียดทางเทคนิค</summary>
                    <pre>{status.detail}</pre>
                  </details>
                )}
                <div className="process-actions">
                  <button type="button" className="btn btn-primary" onClick={() => void handleRetry()} disabled={retrying}>
                    {retrying ? <LoaderCircle size={18} className="spin" /> : <RefreshCw size={18} />} ลองอีกครั้ง
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => navigate("/")}>
                    <ArrowLeft size={18} /> เลือกเพลงอื่น
                  </button>
                </div>
                {retryError && <p className="inline-error">{retryError}</p>}
                <p className="process-tip-text">
                  คำแนะนำ: ตรวจสอบว่าเครื่องหรือเซิร์ฟเวอร์เชื่อมต่อ YouTube ได้ และมี FFmpeg พร้อมใช้งาน หากเป็นวิดีโอที่มีข้อจำกัดด้านอายุ
                  อาจต้องตั้งค่าไฟล์คุกกี้ <code>YTDLP_COOKIES</code>
                </p>
              </div>
            ) : (
              <>
                <div className="process-head">
                  <div>
                    <p className="eyebrow">
                      <Sparkles size={14} /> BACKSTAGE PASS
                    </p>
                    <h2>{ready ? "พร้อมขึ้นเวทีแล้ว!" : isQueued ? "รอคิวก่อนนะ..." : "กำลังปั้นเวทีคาราโอเกะ..."}</h2>
                    <p className="process-sub">
                      {ready
                        ? "ระบบกำลังพาคุณไปที่ห้องร้องเพลง..."
                        : status?.stepLabel || "กำลังเตรียมข้อมูล"}
                    </p>
                  </div>
                  <div className="process-percent" aria-live="polite">
                    <strong>{Math.round(progress)}</strong>
                    <span>%</span>
                  </div>
                </div>

                <div
                  className="progress-rail"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(progress)}
                  aria-label="ความคืบหน้าการประมวลผล"
                >
                  <span className="progress-fill" style={{ width: `${progress}%` }} />
                  <span className="progress-shine" style={{ left: `calc(${progress}% - 14px)` }} />
                </div>

                <ol className="process-steps">
                  {STEPS.map((step, index) => {
                    const done = currentStep > index;
                    const active = currentStep === index;
                    return (
                      <li key={step.key} className={`p-step ${done ? "p-step--done" : ""} ${active ? "p-step--active" : ""}`}>
                        <span className="p-step-dot">
                          {done ? <Check size={15} strokeWidth={3} /> : active ? <LoaderCircle size={16} className="spin" /> : <span>{index + 1}</span>}
                        </span>
                        <div className="p-step-copy">
                          <strong>{step.label}</strong>
                          <small>{step.sub}</small>
                        </div>
                        {active && <span className="p-step-now">กำลังทำ</span>}
                        {done && <span className="p-step-ok">เสร็จแล้ว</span>}
                      </li>
                    );
                  })}
                </ol>

                {pollError && (
                  <p className="process-poll-error">
                    <LoaderCircle size={14} className="spin" /> {pollError}
                  </p>
                )}

                <div className="process-tip">
                  <MicVocal size={18} />
                  <p key={tipIndex}>{TIPS[tipIndex]}</p>
                </div>

                <div className="process-actions process-actions--between">
                  <p className="process-note">
                    ใช้เวลาไม่นานบนการ์ดจอ — <strong>คุณออกจากหน้านี้ได้</strong> ระบบจะทำเพลงต่อในพื้นหลัง แล้วเพลงจะไปปรากฏใน “ห้องเพลงของฉัน”
                  </p>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate("/")}>
                    <ArrowLeft size={16} /> กลับหน้าแรก
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
