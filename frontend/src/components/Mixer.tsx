import { Info, RotateCcw, Subtitles, Volume2 } from "lucide-react";
import type { CSSProperties } from "react";
import {
  PRESETS,
  STEM_META,
  isPresetActive,
  isStemAudible,
  type Preset,
  type StemMuted,
  type StemVolumes,
} from "../audio/mixer";
import type { StemId, Track } from "../types";

interface MixerProps {
  track: Track;
  time: number;
  playing: boolean;
  volumes: StemVolumes;
  muted: StemMuted;
  solo: StemId | null;
  master: number;
  offset: number;
  onVolume: (stem: StemId, value: number) => void;
  onToggleMute: (stem: StemId) => void;
  onToggleSolo: (stem: StemId) => void;
  onPreset: (preset: Preset) => void;
  onMaster: (value: number) => void;
  onOffset: (delta: number) => void;
  onOffsetReset: () => void;
}

export function Mixer({
  track,
  time,
  playing,
  volumes,
  muted,
  solo,
  master,
  offset,
  onVolume,
  onToggleMute,
  onToggleSolo,
  onPreset,
  onMaster,
  onOffset,
  onOffsetReset,
}: MixerProps) {
  const rate = track.energyRate ?? 4;
  const offsetHint = offset === 0 ? "ตรงจังหวะ" : offset > 0 ? `เร็วขึ้น ${offset.toFixed(2)} วิ` : `ช้าลง ${Math.abs(offset).toFixed(2)} วิ`;

  return (
    <section className="mixer-panel" aria-label="มิกเซอร์เสียง 6 แทร็ก">
      <div className="mixer-head">
        <div>
          <p className="eyebrow">AI STEM MIXER</p>
          <h2 className="mixer-title">มิกเซอร์เสียง</h2>
        </div>
        <span className="chip chip--cyan">6 แทร็ก</span>
      </div>

      <div className="preset-block">
        <p className="mixer-label">ชุดมิกซ์สำเร็จรูป</p>
        <div className="preset-scroll" role="group" aria-label="ชุดมิกซ์สำเร็จรูป">
          {PRESETS.map((preset) => {
            const active = isPresetActive(preset, volumes, muted, solo);
            return (
              <button
                key={preset.id}
                type="button"
                className={`preset-btn ${active ? "is-active" : ""}`}
                onClick={() => onPreset(preset)}
                title={preset.description}
                aria-pressed={active}
              >
                <span aria-hidden="true">{preset.emoji}</span>
                {preset.label}
              </button>
            );
          })}
        </div>
        <p className="preset-desc">{PRESETS.find((preset) => isPresetActive(preset, volumes, muted, solo))?.description ?? "ชุดมิกซ์ของคุณเอง — ลากสไลเดอร์หรือกดปิด/ฟังเดี่ยวแต่ละแทร็กได้อิสระ"}</p>
      </div>

      <div className="stem-list">
        {STEM_META.map((stem) => {
          const volume = volumes[stem.id] ?? 0;
          const audible = isStemAudible(stem.id, volumes, muted, solo);
          const arr = track.energy?.[stem.id];
          const energy = playing && arr && arr.length > 0 ? arr[Math.min(arr.length - 1, Math.floor(time * rate))] ?? 0 : 0;
          const amp = audible ? 0.16 + energy * 0.84 : 0.06;
          const sliderStyle = {
            "--pct": `${volume}%`,
            "--accent": stem.color,
          } as CSSProperties;
          const { Icon } = stem;
          return (
            <div
              key={stem.id}
              className={`stem-row ${!audible ? "is-silent" : ""}`}
              style={{ "--stem-color": stem.color } as CSSProperties}
            >
              <div className="stem-top">
                <span className="stem-icon" aria-hidden="true">
                  <Icon size={18} strokeWidth={2.2} />
                </span>
                <div className="stem-name">
                  <strong>{stem.name}</strong>
                  <small>{stem.en}</small>
                </div>
                <span className="stem-val">{volume}%</span>
                <span className="stem-vu" aria-hidden="true" title="ระดับเสียงแทร็กนี้">
                  <i style={{ height: `${Math.max(12, 52 * amp)}%` }} />
                  <i style={{ height: `${Math.max(12, 100 * amp)}%` }} />
                  <i style={{ height: `${Math.max(12, 72 * amp)}%` }} />
                </span>
                <div className="stem-btns">
                  <button
                    type="button"
                    className={`stem-toggle mute-btn ${muted[stem.id] ? "is-active" : ""}`}
                    onClick={() => onToggleMute(stem.id)}
                    aria-pressed={muted[stem.id]}
                    aria-label={`${muted[stem.id] ? "เปิดเสียง" : "ปิดเสียง"} ${stem.name}`}
                    title={muted[stem.id] ? "เปิดเสียงแทร็กนี้" : "ปิดเสียงแทร็กนี้ (Mute)"}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    className={`stem-toggle solo-btn ${solo === stem.id ? "is-active" : ""}`}
                    onClick={() => onToggleSolo(stem.id)}
                    aria-pressed={solo === stem.id}
                    aria-label={`ฟังเฉพาะ ${stem.name}`}
                    title="ฟังเฉพาะแทร็กนี้ (Solo)"
                  >
                    S
                  </button>
                </div>
              </div>
              <div className="stem-slider-row">
                <input
                  className="range stem-range"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={volume}
                  onChange={(event) => onVolume(stem.id, Number(event.target.value))}
                  style={sliderStyle}
                  aria-label={`ระดับเสียง ${stem.name}`}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div className="mixer-foot">
        <div className="master-row">
          <span className="master-ico" aria-hidden="true">
            <Volume2 size={18} />
          </span>
          <div className="master-label">
            <strong>เสียงรวม</strong>
            <small>MASTER</small>
          </div>
          <input
            className="range master-range"
            type="range"
            min={0}
            max={100}
            step={1}
            value={master}
            onChange={(event) => onMaster(Number(event.target.value))}
            style={{ "--pct": `${master}%` } as CSSProperties}
            aria-label="ระดับเสียงรวม"
          />
          <span className="master-val">{master}%</span>
        </div>

        <div className="sync-row">
          <div className="sync-info">
            <span className="sync-ico" aria-hidden="true">
              <Subtitles size={17} />
            </span>
            <div>
              <strong>เลื่อนเนื้อร้อง</strong>
              <small>{offsetHint}</small>
            </div>
          </div>
          <div className="sync-btns" role="group" aria-label="ปรับเวลาของเนื้อร้อง">
            <button type="button" className="sync-btn" onClick={() => onOffset(-0.25)} disabled={offset <= -5} title="ให้เนื้อร้องช้าลง 0.25 วินาที">
              − ช้าลง
            </button>
            <button type="button" className="sync-btn" onClick={() => onOffset(0.25)} disabled={offset >= 5} title="ให้เนื้อร้องเร็วขึ้น 0.25 วินาที">
              เร็วขึ้น +
            </button>
            <button type="button" className="sync-btn sync-btn--reset" onClick={onOffsetReset} disabled={offset === 0} aria-label="รีเซ็ตเวลาของเนื้อร้อง" title="รีเซ็ตให้ตรงจังหวะ">
              <RotateCcw size={14} />
            </button>
          </div>
        </div>
      </div>

      <p className="mixer-note">
        <Info size={14} /> ปุ่ม <strong>M</strong> = ปิดเสียงแทร็ก, <strong>S</strong> = ฟังเฉพาะแทร็กนั้น — กดซ้ำเพื่อยกเลิก
      </p>
    </section>
  );
}
