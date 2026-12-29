import type { CSSProperties } from "react";
import { ExternalLink, ListMusic, RotateCcw, Subtitles } from "lucide-react";
import { mediaUrl } from "../api";
import type { Track } from "../types";

interface LyricsStageProps {
  track: Track;
  time: number;
  playing: boolean;
  ended: boolean;
  offset: number;
  onOpenLyrics: () => void;
  onReplay: () => void;
  onHome: () => void;
}

export function LyricsStage({ track, time, playing, ended, offset, onOpenLyrics, onReplay, onHome }: LyricsStageProps) {
  const lines = track.lyrics ?? [];
  const hasLyrics = lines.length > 0;
  const effectiveTime = time + offset;

  let active = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].start - 0.12 <= effectiveTime) active = index;
    else break;
  }

  const current = active >= 0 ? lines[active] : null;
  const previous = active > 0 ? lines[active - 1] : null;
  const next = active + 1 < lines.length ? lines[active + 1] : null;
  const progress = current
    ? Math.max(0, Math.min(1, (effectiveTime - current.start) / Math.max(0.35, current.end - current.start)))
    : 0;
  const fillStyle = { "--p": `${(progress * 100).toFixed(2)}%` } as CSSProperties;

  return (
    <section className={`stage ${ended ? "stage--ended" : ""} ${playing ? "is-playing" : "is-paused"}`} aria-label="เวทีเนื้อร้องคาราโอเกะ">
      <img
        className="stage-bg"
        src={mediaUrl(track.thumbnail)}
        alt=""
        aria-hidden="true"
        onError={(event) => {
          event.currentTarget.style.display = "none";
        }}
      />
      <div className="stage-scrim" aria-hidden="true" />
      <div className="stage-lights" aria-hidden="true" />
      <div className="stage-grain" aria-hidden="true" />

      <div className="stage-top">
        <span className="vcd-badge">
          <span className="vcd-dot" /> VCD <i>•</i> KARAOKE
        </span>
        <span className="stage-song-chip" title={`${track.title} — ${track.artist}`}>
          <span>{track.title}</span>
          <em>{track.artist}</em>
        </span>
      </div>

      <div className="stage-center">
        {ended ? (
          <div className="stage-end">
            <p className="slate-kicker">APPLAUSE • ENCORE!</p>
            <h2 className="end-title">ร้องจบเพลงแล้ว!</h2>
            <p className="end-sub">เก่งมาก — ปรบมือให้ตัวเองหน่อย 👏</p>
            <p className="end-song">{track.title}</p>
            <div className="end-actions">
              <button type="button" className="btn btn-primary" onClick={onReplay}>
                <RotateCcw size={18} /> ร้องอีกรอบ
              </button>
              <button type="button" className="btn btn-ghost" onClick={onHome}>
                <ListMusic size={18} /> เลือกเพลงใหม่
              </button>
            </div>
          </div>
        ) : hasLyrics && active >= 0 && current ? (
          <div className="lyric-area">
            <div className="lyric-prev" aria-hidden="true">
              {previous?.text ?? "\u00A0"}
            </div>
            <div className="lyric-current-wrap" key={active}>
              <p className="lyric-text karaoke-fill" style={fillStyle}>
                <span className="lyric-base">{current.text}</span>
                <span className="lyric-sung" aria-hidden="true">
                  {current.text}
                </span>
              </p>
            </div>
            <div className="lyric-next">
              {next ? (
                <>
                  <span className="lyric-next-label">ต่อไป</span>
                  <span className="lyric-next-text">{next.text}</span>
                </>
              ) : (
                <>
                  <span className="lyric-next-label">ท้ายเพลง</span>
                  <span className="lyric-next-text">♪ ดนตรีส่งท้าย ♪</span>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="stage-slate">
            <p className="slate-kicker">
              {track.demo ? "ORIGINAL DEMO • ไมค์ทอง 90" : "ไมค์ทอง 90 เสนอ"}
            </p>
            <h2 className="slate-title">{track.title}</h2>
            <p className="slate-artist">{track.artist}</p>
            <div className="slate-divider" aria-hidden="true">
              <span />
              <i>♪</i>
              <span />
            </div>
            {hasLyrics ? (
              <>
                <p className="slate-hint">{playing ? "♪ กำลังเล่นดนตรีนำ..." : "กดปุ่ม PLAY แล้วเริ่มร้องได้เลย"}</p>
                {next && (
                  <p className="slate-teaser">
                    <span>ท่อนแรก</span> {next.text}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="slate-hint">เพลงนี้ยังไม่มีเนื้อร้องซิงก์ — เพิ่มเองได้ง่าย ๆ ในไม่กี่วินาที</p>
                <div className="slate-actions">
                  <button type="button" className="btn btn-primary btn-sm" onClick={onOpenLyrics}>
                    <Subtitles size={17} /> เพิ่มเนื้อร้อง (LRC / ข้อความ)
                  </button>
                  {track.sourceUrl && (
                    <a className="btn btn-ghost btn-sm" href={track.sourceUrl} target="_blank" rel="noreferrer">
                      <ExternalLink size={16} /> เปิดต้นฉบับบน YouTube
                    </a>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="stage-bottom">
        <span className="stage-bottom-tag">{playing ? "● กำลังเล่น" : ended ? "■ จบเพลง" : "❚❚ พักอยู่"}</span>
        <span className="stage-bottom-tag stage-bottom-tag--right">{track.lyricsSource === "original-demo" ? "เนื้อร้องต้นฉบับเดโม" : hasLyrics ? "เนื้อร้องซิงก์" : "ยังไม่มีเนื้อร้อง"}</span>
      </div>
    </section>
  );
}
