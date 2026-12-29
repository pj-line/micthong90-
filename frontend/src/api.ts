import type { HealthInfo, JobStatus, SearchResult, Track } from "./types";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

export class ApiError extends Error {
  status: number;
  detail?: unknown;

  constructor(message: string, status: number, detail?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

/** Resolve media / API URLs when the frontend is hosted separately from the backend. */
export function mediaUrl(path?: string | null): string {
  if (!path) return "";
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${suffix}`;
}

function extractDetail(payload: unknown): { message: string | null; detail: unknown } {
  if (!payload || typeof payload !== "object") return { message: null, detail: payload };
  const raw = (payload as { detail?: unknown }).detail;
  if (typeof raw === "string") return { message: raw, detail: raw };
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const record = raw as { message?: unknown; detail?: unknown };
    return {
      message: typeof record.message === "string" ? record.message : null,
      detail: record.detail ?? raw,
    };
  }
  if (Array.isArray(raw)) {
    const first = raw[0] as { msg?: string } | undefined;
    return { message: first?.msg ? `ข้อมูลไม่ถูกต้อง: ${first.msg}` : "ข้อมูลไม่ถูกต้อง", detail: raw };
  }
  return { message: null, detail: raw };
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...(init?.headers || {}),
      },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ — ตรวจสอบว่า backend ทำงานอยู่ หรือยังไม่ได้ตั้งค่า URL ของเซิร์ฟเวอร์", 0);
  }
  const contentType = response.headers.get("content-type") || "";
  const payload: unknown = contentType.includes("application/json") ? await response.json().catch(() => null) : await response.text();
  if (!response.ok) {
    const parsed = extractDetail(payload);
    const fallback =
      response.status === 404
        ? "ไม่พบข้อมูลที่ต้องการ"
        : response.status >= 500
          ? "เซิร์ฟเวอร์ขัดข้อง กรุณาลองใหม่อีกครั้ง"
          : "คำขอไม่สำเร็จ";
    throw new ApiError(parsed.message || fallback, response.status, parsed.detail);
  }
  return payload as T;
}

export const api = {
  health(signal?: AbortSignal): Promise<HealthInfo> {
    return request<HealthInfo>("/api/health", { signal });
  },

  async search(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
    const data = await request<{ results: SearchResult[] }>(`/api/search?q=${encodeURIComponent(query)}&limit=12`, { signal });
    return data.results;
  },

  addTrack(url: string): Promise<JobStatus> {
    return request<JobStatus>("/api/tracks", { method: "POST", body: JSON.stringify({ url }) });
  },

  trackStatus(id: string, signal?: AbortSignal): Promise<JobStatus> {
    return request<JobStatus>(`/api/tracks/${encodeURIComponent(id)}/status`, { signal });
  },

  getTrack(id: string, signal?: AbortSignal): Promise<Track> {
    return request<Track>(`/api/tracks/${encodeURIComponent(id)}`, { signal });
  },

  async library(signal?: AbortSignal): Promise<Track[]> {
    const data = await request<{ tracks: Track[] }>("/api/library", { signal });
    return data.tracks;
  },

  deleteTrack(id: string): Promise<{ ok: boolean; id: string }> {
    return request<{ ok: boolean; id: string }>(`/api/tracks/${encodeURIComponent(id)}`, { method: "DELETE" });
  },

  updateLyrics(id: string, text: string): Promise<Track> {
    return request<Track>(`/api/tracks/${encodeURIComponent(id)}/lyrics`, {
      method: "PUT",
      body: JSON.stringify({ text }),
    });
  },
};
