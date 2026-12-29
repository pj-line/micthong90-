import type { LucideIcon } from "lucide-react";
import { AudioLines, Drum, Guitar, MicVocal, Piano, Sparkles } from "lucide-react";
import type { StemId } from "../types";

export interface StemMeta {
  id: StemId;
  name: string;
  en: string;
  hint: string;
  color: string;
  Icon: LucideIcon;
}

export const STEM_META: StemMeta[] = [
  { id: "vocals", name: "เสียงร้องนำ", en: "VOCALS", hint: "เสียงนักร้อง / ทำนองไกด์", color: "#ff4fa3", Icon: MicVocal },
  { id: "drums", name: "กลอง", en: "DRUMS", hint: "กระเดื่อง สแนร์ ไฮแฮท", color: "#ffb020", Icon: Drum },
  { id: "bass", name: "เบส", en: "BASS", hint: "เสียงทุ้มและจังหวะเบส", color: "#22d3ee", Icon: AudioLines },
  { id: "guitar", name: "กีตาร์", en: "GUITAR", hint: "กีตาร์ไฟฟ้า / อะคูสติก", color: "#78f59b", Icon: Guitar },
  { id: "piano", name: "เปียโน", en: "PIANO & KEYS", hint: "เปียโน คีย์บอร์ด ออร์แกน", color: "#b69cff", Icon: Piano },
  { id: "other", name: "เครื่องดนตรีอื่น ๆ", en: "OTHER", hint: "แพด เครื่องสาย เครื่องเป่า", color: "#ff8a5b", Icon: Sparkles },
];

export const STEM_BY_ID = Object.fromEntries(STEM_META.map((item) => [item.id, item])) as Record<StemId, StemMeta>;

export type StemVolumes = Record<StemId, number>;
export type StemMuted = Record<StemId, boolean>;

export const DEFAULT_VOLUMES: StemVolumes = {
  vocals: 0,
  drums: 100,
  bass: 100,
  guitar: 100,
  piano: 100,
  other: 100,
};

export const DEFAULT_MUTED: StemMuted = {
  vocals: false,
  drums: false,
  bass: false,
  guitar: false,
  piano: false,
  other: false,
};

export interface Preset {
  id: string;
  label: string;
  description: string;
  volumes: StemVolumes;
  emoji: string;
}

export const PRESETS: Preset[] = [
  {
    id: "karaoke",
    label: "คาราโอเกะ",
    description: "ตัดเสียงร้องนำออก เหลือดนตรีเต็มวง",
    volumes: { vocals: 0, drums: 100, bass: 100, guitar: 100, piano: 100, other: 100 },
    emoji: "🎤",
  },
  {
    id: "original",
    label: "ต้นฉบับ",
    description: "ฟังครบทุกแทร็กเหมือนต้นฉบับ",
    volumes: { vocals: 100, drums: 100, bass: 100, guitar: 100, piano: 100, other: 100 },
    emoji: "💿",
  },
  {
    id: "guide",
    label: "ฝึกร้องตาม",
    description: "เปิดเสียงร้องนำเบา ๆ คอยนำทำนอง",
    volumes: { vocals: 55, drums: 85, bass: 90, guitar: 85, piano: 90, other: 75 },
    emoji: "🎧",
  },
  {
    id: "acoustic",
    label: "อะคูสติก",
    description: "เบากลอง เน้นกีตาร์ เปียโน และเสียงร้อง",
    volumes: { vocals: 45, drums: 30, bass: 75, guitar: 100, piano: 95, other: 45 },
    emoji: "🪕",
  },
];

export const MIN_SEMITONES = -6;
export const MAX_SEMITONES = 6;

export function isPresetActive(preset: Preset, volumes: StemVolumes, muted: StemMuted, solo: StemId | null): boolean {
  if (solo !== null) return false;
  if (Object.values(muted).some(Boolean)) return false;
  return STEM_META.every((stem) => preset.volumes[stem.id] === volumes[stem.id]);
}

export function isStemAudible(stem: StemId, volumes: StemVolumes, muted: StemMuted, solo: StemId | null): boolean {
  if ((volumes[stem] ?? 0) <= 0) return false;
  if (solo) return solo === stem;
  return !muted[stem];
}

export function keyLabel(semitones: number): { title: string; hint: string } {
  if (semitones === 0) return { title: "คีย์เดิม", hint: "0 ครึ่งเสียง" };
  const amount = Math.abs(semitones);
  return {
    title: semitones > 0 ? `คีย์ +${semitones}` : `คีย์ ${semitones}`,
    hint: semitones > 0 ? `สูงขึ้น ${amount} ครึ่งเสียง` : `ต่ำลง ${amount} ครึ่งเสียง`,
  };
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const minutes = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
}

export function formatDuration(seconds: number): string {
  return formatTime(seconds);
}
