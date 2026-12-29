import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import {
  Captions,
  Eraser,
  FileText,
  Info,
  ListMusic,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Save,
  TimerReset,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api";
import type { LyricLine, Track } from "../types";

export interface LyricsTransport {
  getTime: () => number;
  togglePlay: () => void;
  seekBy: (delta: number) => void;
}

interface LyricsModalProps {
  track: Track;
  transport: LyricsTransport;
  ready: boolean;
  playing: boolean;
  onClose: () => void;
  onSaved: (track: Track, message: string) => void;
}

interface DraftLine {
  id: number;
  startText: string;
  text: string;
}

type Mode = "lines" | "text";

const STAMP_PATTERN = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
const STAMP_GLOBAL = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
const OFFSET_GLOBAL = /\[offset:\s*[+-]?\d+\s*\]/gi;

function roundTime(value: number): number {
  return Math.max(0, Math.round(value * 100) / 100);
}

function formatStamp(seconds: number): string {
  const total = roundTime(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total - minutes * 60;
  return `${String(minutes).padStart(2, "0")}:${rest.toFixed(2).padStart(5, "0")}`;
}

function fractionToSeconds(raw: string | undefined): number {
  if (!raw) return 0;
  if (raw.length === 1) return Number(raw) / 10;
  if (raw.length === 2) return Number(raw) / 100;
  return Number(raw) / 1000;
}

/** Accepts "mm:ss.xx" (LRC style) or plain seconds like "83.5". */
function parseStamp(input: string): number | null {
  const value = input.trim();
  if (!value) return null;
  const match = /^(\d{1,3}):(\d{1,2})(?:[.,:](\d{1,3}))?$/.exec(value);
  if (match) {
    const minutes = Number(match[1]);
    const seconds = Number(match[2]);
    return roundTime(minutes * 60 + seconds + fractionToSeconds(match[3]));
  }
  if (/^\d+(?:[.,]\d+)?$/.test(value)) {
    return roundTime(Number(value.replace(",", ".")));
  }
  return null;
}

function toLrc(lines: LyricLine[]): string {
  return lines
    .map((line) => {
      const safeStart = Math.max(0, line.start);
      return `[${formatStamp(safeStart)}]${line.text}`;
    })
    .join("\n");
}

function draftToLrc(rows: DraftLine[]): string {
  return rows
    .map((row) => ({
      id: row.id,
      start: parseStamp(row.startText) ?? 0,
      text: row.text.trim().replace(/\s*\n\s*/g, " "),
    }))
    .filter((row) => row.text !== "")
    .sort((a, b) => a.start - b.start || a.id - b.id)
    .map((row) => `[${formatStamp(row.start)}]${row.text}`)
    .join("\n");
}

function textToDraft(text: string, duration: number, nextId: () => number): DraftLine[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  if (STAMP_PATTERN.test(text)) {
    const timed: { start: number; text: string; order: number }[] = [];
    let order = 0;
    for (const source of lines) {
      const stamps = [...source.matchAll(STAMP_GLOBAL)];
      if (!stamps.length) continue;
      const body = source.replace(STAMP_GLOBAL, "").replace(OFFSET_GLOBAL, "").trim();
      if (!body) continue;
      for (const stamp of stamps) {
        const start = Number(stamp[1]) * 60 + Number(stamp[2]) + fractionToSeconds(stamp[3]);
        timed.push({ start: roundTime(start), text: body, order: order++ });
      }
    }
    timed.sort((a, b) => a.start - b.start || a.order - b.order);
    return timed.map((item) => ({ id: nextId(), startText: formatStamp(item.start), text: item.text }));
  }

  // Plain text: distribute evenly across the song, matching the backend algorithm.
  const plain = lines.map((line) => line.trim()).filter(Boolean);
  if (!plain.length) return [];
  const safeDuration = Math.max(duration || 0, 5);
  const startAt = Math.min(Math.max(3, safeDuration * 0.08), safeDuration * 0.2);
  const endAt = Math.max(startAt + 2, safeDuration - Math.min(6, safeDuration * 0.08));
  const slot = (endAt - startAt) / plain.length;
  return plain.map((body, index) => ({
    id: nextId(),
    startText: formatStamp(startAt + index * slot),
    text: body,
  }));
}

function sourceLabel(source: string, count: number): string {
  switch (source) {
    case "youtube-auto":
      return `ดึงอัตโนมัติจาก YouTube • ${count} ท่อน (อาจฟังผิด — แก้ทีละท่อนได้)`;
    case "youtube-manual":
      return `คำบรรยายทางการจาก YouTube • ${count} ท่อน`;
    case "user-lrc":
      return `เนื้อร้อง LRC ที่คุณวางเอง • ${count} ท่อน`;
    case "user-plain":
      return `เนื้อร้องข้อความธรรมดาที่เกลี่ยจังหวะไว้ • ${count} ท่อน`;
    case "original-demo":
      return `เนื้อร้องต้นฉบับของเพลงเดโม • ${count} ท่อน`;
    default:
      return count > 0 ? `เนื้อร้อง • ${count} ท่อน` : "ยังไม่มีเนื้อร้องสำหรับเพลงนี้";
  }
}

function LyricsModalImpl({ track, transport, ready, playing, onClose, onSaved }: LyricsModalProps) {
  const readOnly = Boolean(track.demo);
  const existing = track.lyrics ?? [];
  const idRef = useRef(0);
  const nextId = useCallback(() => {
    idRef.current += 1;
    return idRef.current;
  }, []);

  const [mode, setMode] = useState<Mode>(() => (readOnly || existing.length === 0 ? "text" : "lines"));
  const [text, setText] = useState(() => toLrc(existing));
  const [rows, setRows] = useState<DraftLine[]>(() =>
    existing.map((line) => ({ id: nextId(), startText: formatStamp(line.start), text: line.text })),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clearArmed, setClearArmed] = useState(false);
  const [liveTime, setLiveTime] = useState(() => transport.getTime());
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const clearTimer = useRef<number | null>(null);
  const didAutoFocus = useRef(false);

  // Lock background scroll while the modal is open.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  // Focus the textarea once when the modal opens straight into paste mode.
  useEffect(() => {
    if (readOnly || mode !== "text" || didAutoFocus.current) return;
    didAutoFocus.current = true;
    const timer = window.setTimeout(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [mode, readOnly]);

  useEffect(() => {
    return () => {
      if (clearTimer.current) window.clearTimeout(clearTimer.current);
    };
  }, []);

  // Poll playback position for the live clock / "use this time" button. The
  // parent updates a ref every tick, so this stays cheap even with many rows.
  useEffect(() => {
    setLiveTime(transport.getTime());
    const timer = window.setInterval(() => setLiveTime(transport.getTime()), playing ? 100 : 400);
    return () => window.clearInterval(timer);
  }, [playing, transport]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const disarmClear = () => {
    setClearArmed(false);
    if (clearTimer.current) {
      window.clearTimeout(clearTimer.current);
      clearTimer.current = null;
    }
  };

  const switchMode = (next: Mode) => {
    if (next === mode || saving) return;
    setError(null);
    disarmClear();
    if (next === "text") {
      setText(draftToLrc(rows));
    } else {
      setRows(textToDraft(text, track.duration, nextId));
    }
    setMode(next);
  };

  const updateRow = (id: number, patch: Partial<Pick<DraftLine, "startText" | "text">>) => {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    if (error) setError(null);
  };

  const normalizeRowTime = (id: number) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const parsed = parseStamp(row.startText);
        return parsed === null ? row : { ...row, startText: formatStamp(parsed) };
      }),
    );
  };

  const stampRowNow = (id: number) => {
    const now = formatStamp(transport.getTime());
    updateRow(id, { startText: now });
    setLiveTime(transport.getTime());
  };

  const addRow = () => {
    const now = roundTime(transport.getTime());
    let start = now;
    if (now <= 0.05) {
      const lastStart = rows.length ? parseStamp(rows[rows.length - 1].startText) : null;
      start = lastStart !== null ? roundTime(lastStart + 3) : 0;
    }
    const id = nextId();
    setRows((prev) => [...prev, { id, startText: formatStamp(start), text: "" }]);
    setError(null);
    window.requestAnimationFrame(() => {
      const el = document.getElementById(`lyric-text-${id}`) as HTMLInputElement | null;
      el?.focus();
      el?.scrollIntoView({ block: "nearest" });
    });
  };

  const removeRow = (id: number) => {
    setRows((prev) => prev.filter((row) => row.id !== id));
  };

  const removeEmptyRows = () => {
    setRows((prev) => prev.filter((row) => row.text.trim() !== ""));
  };

  const handleClearText = () => {
    if (saving) return;
    if (!clearArmed) {
      setClearArmed(true);
      if (clearTimer.current) window.clearTimeout(clearTimer.current);
      clearTimer.current = window.setTimeout(() => setClearArmed(false), 3500);
      return;
    }
    disarmClear();
    setText("");
    setError(null);
    textareaRef.current?.focus();
  };

  const handleStripTimestamps = () => {
    const next = text
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((line) => line.replace(STAMP_GLOBAL, "").replace(OFFSET_GLOBAL, "").trim())
      .filter(Boolean)
      .join("\n");
    setText(next);
    setError(null);
    disarmClear();
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 500_000) {
      setError("ไฟล์เนื้อร้องใหญ่เกินไป (สูงสุด 500 KB)");
      return;
    }
    try {
      const content = await file.text();
      setText(content.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n"));
      setError(null);
      disarmClear();
    } catch {
      setError("อ่านไฟล์ไม่สำเร็จ — ลองบันทึกเป็น UTF-8 แล้วนำเข้าอีกครั้ง");
    }
  };

  const handleSave = async () => {
    if (readOnly || saving) return;
    let payload = "";
    if (mode === "text") {
      if (!text.trim()) {
        setError("กรุณาวางเนื้อร้องก่อนบันทึก");
        return;
      }
      payload = text;
    } else {
      const withText = rows
        .map((row, index) => ({ row, index }))
        .filter(({ row }) => row.text.trim() !== "");
      if (withText.length === 0) {
        setError("กรุณาเพิ่มเนื้อร้องอย่างน้อย 1 ท่อนก่อนบันทึก");
        return;
      }
      const timed: { id: number; start: number; text: string }[] = [];
      for (const { row, index } of withText) {
        const start = parseStamp(row.startText);
        if (start === null) {
          setError(`เวลาเริ่มของท่อนที่ ${index + 1} ไม่ถูกต้อง — ใช้รูปแบบ นาที:วินาที เช่น 01:23.45`);
          return;
        }
        timed.push({ id: row.id, start, text: row.text.trim() });
      }
      timed.sort((a, b) => a.start - b.start || a.id - b.id);
      payload = timed.map((line) => `[${formatStamp(line.start)}]${line.text}`).join("\n");
    }

    setSaving(true);
    setError(null);
    try {
      const updated = await api.updateLyrics(track.id, payload);
      onSaved(updated, `บันทึกเนื้อร้องแล้ว • ${updated.lyrics.length} ท่อน`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "บันทึกเนื้อร้องไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const hasEmptyRows = rows.some((row) => row.text.trim() === "");

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}
    >
      <div className="modal modal--lyrics" role="dialog" aria-modal="true" aria-labelledby="lyrics-modal-title">
        <div className="modal-head">
          <div>
            <p className="eyebrow">
              <Captions size={15} /> LYRICS STUDIO
            </p>
            <h2 id="lyrics-modal-title">เนื้อร้องของเพลงนี้</h2>
            <p className="modal-sub">{sourceLabel(track.lyricsSource, track.lyrics?.length ?? 0)}</p>
          </div>
          <button
            type="button"
            className="icon-btn icon-btn--soft modal-close"
            onClick={onClose}
            aria-label="ปิดหน้าต่างเนื้อร้อง"
            disabled={saving}
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <p className="modal-song">
            <strong>{track.title}</strong> <span>— {track.artist}</span>
          </p>

          {!readOnly && (
            <div className="lyrics-tabs" role="tablist" aria-label="วิธีแก้ไขเนื้อร้อง">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "lines"}
                className={`lyrics-tab${mode === "lines" ? " is-active" : ""}`}
                onClick={() => switchMode("lines")}
                disabled={saving}
              >
                <ListMusic size={15} /> แก้ทีละท่อน <span className="lyrics-tab-count">{rows.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "text"}
                className={`lyrics-tab${mode === "text" ? " is-active" : ""}`}
                onClick={() => switchMode("text")}
                disabled={saving}
              >
                <FileText size={15} /> วางข้อความ / LRC
              </button>
            </div>
          )}

          {!readOnly && mode === "lines" ? (
            <>
              <div className="modal-transport" role="group" aria-label="เครื่องเล่นสำหรับจับเวลาเนื้อร้อง">
                <button
                  type="button"
                  className="icon-btn icon-btn--soft modal-transport-step"
                  onClick={() => transport.seekBy(-5)}
                  disabled={!ready}
                  aria-label="ย้อนกลับ 5 วินาที"
                  title="ย้อนกลับ 5 วินาที"
                >
                  <RotateCcw size={17} />
                </button>
                <button
                  type="button"
                  className="modal-transport-play"
                  onClick={() => transport.togglePlay()}
                  disabled={!ready}
                  title={playing ? "หยุดชั่วคราว" : "เล่นเพื่อฟังและจับเวลาท่อน"}
                >
                  {playing ? <Pause size={17} /> : <Play size={17} />}
                  {playing ? "หยุดชั่วคราว" : "เล่นเพื่อจับเวลา"}
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--soft modal-transport-step"
                  onClick={() => transport.seekBy(5)}
                  disabled={!ready}
                  aria-label="ไปข้างหน้า 5 วินาที"
                  title="ไปข้างหน้า 5 วินาที"
                >
                  <RotateCw size={17} />
                </button>
                <div className="modal-transport-clock" aria-live="off">
                  <span>เวลาปัจจุบัน</span>
                  <strong>{formatStamp(liveTime)}</strong>
                </div>
              </div>

              {!ready && (
                <p className="modal-transport-warn">
                  <Info size={14} /> เสียงยังโหลดไม่เสร็จ — ระหว่างนี้พิมพ์แก้ข้อความหรือใส่เวลาเองได้เลย
                </p>
              )}

              <div className="lyric-rows" role="list" aria-label="รายการท่อนเนื้อร้อง">
                {rows.length === 0 && (
                  <div className="lyric-rows-empty">
                    <p>ยังไม่มีท่อนเนื้อร้องสำหรับเพลงนี้</p>
                    <span>
                      กด “เพิ่มท่อน” เพื่อพิมพ์ทีละท่อน แล้วกด “ใช้เวลานี้” ขณะเพลงเล่นเพื่อจับเวลาเริ่มของแต่ละท่อน
                    </span>
                  </div>
                )}
                {rows.map((row, index) => (
                  <div className="lyric-row" role="listitem" key={row.id}>
                    <span className="lyric-row-no" aria-hidden="true">
                      {index + 1}
                    </span>
                    <input
                      className="lyric-time-input"
                      value={row.startText}
                      onChange={(event) => updateRow(row.id, { startText: event.target.value })}
                      onBlur={() => normalizeRowTime(row.id)}
                      placeholder="00:00.00"
                      aria-label={`เวลาเริ่มท่อนที่ ${index + 1}`}
                      spellCheck={false}
                      autoComplete="off"
                      disabled={saving}
                    />
                    <button
                      type="button"
                      className="lyric-now-btn"
                      onClick={() => stampRowNow(row.id)}
                      disabled={!ready || saving}
                      title="ตั้งเวลาเริ่มท่อนนี้เป็นเวลาปัจจุบันของเพลง"
                    >
                      <TimerReset size={14} /> ใช้เวลานี้
                    </button>
                    <input
                      id={`lyric-text-${row.id}`}
                      className="lyric-text-input"
                      value={row.text}
                      onChange={(event) => updateRow(row.id, { text: event.target.value })}
                      placeholder="พิมพ์เนื้อร้องของท่อนนี้..."
                      aria-label={`เนื้อร้องท่อนที่ ${index + 1}`}
                      autoComplete="off"
                      disabled={saving}
                    />
                    <button
                      type="button"
                      className="icon-btn icon-btn--soft lyric-row-del"
                      onClick={() => removeRow(row.id)}
                      aria-label={`ลบท่อนที่ ${index + 1}`}
                      title="ลบท่อนนี้"
                      disabled={saving}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="lyric-rows-foot">
                <button type="button" className="btn btn-ghost btn-sm" onClick={addRow} disabled={saving}>
                  <Plus size={16} /> เพิ่มท่อน
                </button>
                {hasEmptyRows && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={removeEmptyRows} disabled={saving}>
                    <Eraser size={15} /> ลบท่อนว่าง
                  </button>
                )}
                <span className="lyric-rows-hint">กด “ใช้เวลานี้” ขณะเพลงเล่นเพื่อจับเวลาเริ่มท่อน</span>
              </div>

              <div className="modal-help">
                <p>
                  <Info size={15} />
                  <span>
                    <strong>เคล็ดลับ:</strong> แก้ข้อความที่ระบบฟังผิดได้ในช่องแต่ละท่อน · ลบท่อนที่เป็นเสียงรบกวนหรือท่อนซ้ำเกินทิ้งได้ ·
                    ถ้าเวลาเพี้ยนให้เล่นเพลงจากแถบด้านบนแล้วกด “ใช้เวลานี้” ตอนท่อนนั้นเริ่มพอดี · ระบบจะเรียงท่อนตามเวลาให้เองเมื่อบันทึก
                  </span>
                </p>
              </div>
            </>
          ) : (
            <>
              {!readOnly && (
                <div className="lyrics-tools">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => fileRef.current?.click()}
                    disabled={saving}
                  >
                    <Upload size={15} /> นำเข้าไฟล์ .lrc / .txt
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    className="sr-only"
                    accept=".lrc,.txt,.text,text/plain"
                    tabIndex={-1}
                    onChange={(event) => void handleFile(event)}
                  />
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={handleStripTimestamps}
                    disabled={saving || !text.trim()}
                    title="ลบแท็กเวลา [นาที:วินาที] ออกจากทุกบรรทัด เพื่อบันทึกเป็นข้อความธรรมดาและให้ระบบเกลี่ยจังหวะใหม่"
                  >
                    <Eraser size={15} /> ลบแท็กเวลา
                  </button>
                  <button
                    type="button"
                    className={`btn btn-ghost btn-sm${clearArmed ? " is-danger" : ""}`}
                    onClick={handleClearText}
                    disabled={saving || !text.trim()}
                    title="ล้างข้อความทั้งหมดในช่อง"
                  >
                    <Trash2 size={15} /> {clearArmed ? "กดอีกครั้งเพื่อล้าง" : "ล้างทั้งหมด"}
                  </button>
                </div>
              )}

              <label className="sr-only" htmlFor="lyrics-textarea">
                เนื้อร้องในรูปแบบ LRC หรือข้อความธรรมดา
              </label>
              <textarea
                id="lyrics-textarea"
                ref={textareaRef}
                className="modal-textarea"
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  if (error) setError(null);
                }}
                readOnly={readOnly}
                spellCheck={false}
                placeholder={
                  "[00:12.50]ท่อนแรกของเพลง\n[00:17.20]ท่อนต่อไปของเพลง\n[00:21.80]หรือจะพิมพ์เนื้อเพลงธรรมดาทีละบรรทัดก็ได้"
                }
              />

              {!readOnly && (
                <div className="modal-help">
                  <p>
                    <Info size={15} />
                    <span>
                      <strong>แบบ LRC:</strong> ใส่เวลา <code>[นาที:วินาที.เศษวินาที]</code> หน้าบรรทัด เช่น <code>[00:12.50]</code>{" "}
                      เพื่อให้ตัวอักษรวิ่งตรงจังหวะ — ถ้าใช้ LRC ต้องมีเวลาทุกบรรทัด บรรทัดที่ไม่มีเวลาจะถูกข้าม
                    </span>
                  </p>
                  <p>
                    <Info size={15} />
                    <span>
                      <strong>แบบข้อความธรรมดา:</strong> พิมพ์เนื้อเพลงทีละบรรทัด ระบบจะเกลี่ยจังหวะให้ทั้งเพลงอัตโนมัติ —
                      หรือนำเข้าไฟล์ .lrc/.txt แล้วกด “ลบแท็กเวลา” เพื่อเริ่มใหม่ก็ได้
                    </span>
                  </p>
                  <p>
                    <Info size={15} />
                    <span>
                      <strong>เคล็ดลับ:</strong> เนื้อร้องอัตโนมัติจาก YouTube อาจฟังผิดหรือติดแท็กเสียงอย่าง <code>[เพลง]</code> —
                      วางเนื้อเพลงที่ถูกต้องทับได้เลย หรือสลับไปแท็บ “แก้ทีละท่อน” เพื่อแก้เฉพาะบรรทัดที่ผิดและจับเวลาใหม่
                    </span>
                  </p>
                </div>
              )}
            </>
          )}

          {readOnly && (
            <div className="modal-note">
              <Info size={16} /> เพลงเดโมเป็นตัวอย่างต้นฉบับของไมค์ทอง 90 จึงแก้ไขเนื้อร้องไม่ได้ — ลองเพิ่มเนื้อร้องให้เพลงจาก YouTube ได้เลย
            </div>
          )}

          {error && (
            <p className="modal-error" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
            {readOnly ? "ปิด" : "ยกเลิก"}
          </button>
          {!readOnly && (
            <button type="button" className="btn btn-primary" onClick={() => void handleSave()} disabled={saving}>
              {saving ? <LoaderCircle size={18} className="spin" /> : <Save size={18} />}
              {saving ? "กำลังบันทึก..." : "บันทึกเนื้อร้อง"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export const LyricsModal = memo(LyricsModalImpl);
