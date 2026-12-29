export const STEM_IDS = ["vocals", "drums", "bass", "guitar", "piano", "other"] as const;
export type StemId = (typeof STEM_IDS)[number];

export interface LyricLine {
  start: number;
  end: number;
  text: string;
}

export interface Track {
  id: string;
  source: "youtube" | "demo" | string;
  demo?: boolean;
  title: string;
  rawTitle?: string;
  artist: string;
  channel?: string;
  duration: number;
  thumbnail: string;
  sourceUrl?: string | null;
  stems: Record<StemId, string>;
  energy?: Partial<Record<StemId, number[]>>;
  energyRate?: number;
  sampleRate?: number;
  lyrics: LyricLine[];
  lyricsSource: string;
  lyricsLanguage?: string | null;
  hasLyrics: boolean;
  createdAt: number;
  readyAt?: string;
  bpm?: number;
  key?: string;
  description?: string;
}

export interface SearchResult {
  id: string;
  title: string;
  displayTitle: string;
  channel: string;
  duration: number;
  thumbnail: string;
  url: string;
}

export interface JobStatus {
  id: string;
  status: "queued" | "processing" | "ready" | "failed";
  step: string;
  stepLabel?: string;
  progress: number;
  message?: string;
  error?: string | null;
  detail?: string | null;
  title?: string | null;
  artist?: string | null;
  thumbnail?: string | null;
  track?: Track | null;
}

export interface HealthInfo {
  ok: boolean;
  app: string;
  ffmpeg: string | null;
  ytDlp: string | null;
  separator?: {
    model?: string;
    loaded?: boolean;
    cuda?: boolean;
    device?: string;
    torch?: string;
  };
  libraryCount?: number;
}

export interface PendingHint {
  title?: string;
  artist?: string;
  thumbnail?: string;
  duration?: number;
  url?: string;
}
