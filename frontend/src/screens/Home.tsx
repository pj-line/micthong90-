import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Captions,
  CheckCircle2,
  Clock,
  Disc3,
  ExternalLink,
  Headphones,
  Layers,
  LoaderCircle,
  MicVocal,
  MonitorSmartphone,
  Play,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Youtube,
} from "lucide-react";
import { api, mediaUrl } from "../api";
import type { HealthInfo, PendingHint, SearchResult, Track } from "../types";
import { formatDuration } from "../audio/mixer";
import { Logo } from "../components/Logo";

const QUICK_SEARCHES = ["เพลงช้า 90s", "เบิร์ด ธงไชย", "ทาทา ยัง", "คาราโอเกะ 90s", "เจตริน", "ลูกทุ่ง 90s"];
const CACHE_KEY = "mt90_search_cache_v1";

interface CachedSearch {
  query: string;
  results: SearchResult[];
  at: number;
}

export function savePendingHint(id: string, hint: PendingHint): void {
  try {
    sessionStorage.setItem(`mt90_pending_${id}`, JSON.stringify(hint));
  } catch {
    // storage can be unavailable in private mode; processing page still works
  }
}

export function readPendingHint(id: string): PendingHint | null {
  try {
    const raw = sessionStorage.getItem(`mt90_pending_${id}`);
    return raw ? (JSON.parse(raw) as PendingHint) : null;
  } catch {
    return null;
  }
}

interface HomeProps {
  navigate: (to: string, options?: { replace?: boolean }) => void;
}

export function Home({ navigate }: HomeProps) {
  const [query, setQuery] = useState("");
  const [lastQuery, setLastQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addError, setAddError] = useState<string | null>(null);

  const [library, setLibrary] = useState<Track[]>([]);
  const [libraryLoading, setLibraryLoading] = useState(true);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [health, setHealth] = useState<HealthInfo | "offline" | null>(null);

  const searchAbortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const confirmTimer = useRef<number | null>(null);

  const loadLibrary = useCallback(async () => {
    setLibraryError(null);
    try {
      const tracks = await api.library();
      setLibrary(tracks);
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : "โหลดห้องเพลงไม่สำเร็จ");
    } finally {
      setLibraryLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLibrary();
    const healthAbort = new AbortController();
    api
      .health(healthAbort.signal)
      .then((data) => setHealth(data))
      .catch((error) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) setHealth("offline");
      });
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const cached = JSON.parse(raw) as CachedSearch;
        if (cached && Array.isArray(cached.results) && Date.now() - cached.at < 30 * 60 * 1000) {
          setQuery(cached.query || "");
          setLastQuery(cached.query || "");
          setResults(cached.results);
          setHasSearched(cached.results.length > 0);
        }
      }
    } catch {
      // ignore corrupt cache
    }
    const onFocus = () => {
      void loadLibrary();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      healthAbort.abort();
      searchAbortRef.current?.abort();
      window.removeEventListener("focus", onFocus);
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    };
  }, [loadLibrary]);

  const runSearch = useCallback(async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) {
      setSearchError("พิมพ์ชื่อเพลง นักร้อง หรือวางลิงก์ YouTube ก่อนนะครับ");
      inputRef.current?.focus();
      return;
    }
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearching(true);
    setSearchError(null);
    setAddError(null);
    setLastQuery(q);
    try {
      const found = await api.search(q, controller.signal);
      setResults(found);
      setHasSearched(true);
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ query: q, results: found, at: Date.now() } satisfies CachedSearch));
      } catch {
        // ignore storage errors
      }
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setSearchError(error instanceof Error ? error.message : "ค้นหาไม่สำเร็จ กรุณาลองใหม่");
      setResults([]);
      setHasSearched(true);
    } finally {
      if (searchAbortRef.current === controller) {
        setSearching(false);
        searchAbortRef.current = null;
      }
    }
  }, []);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runSearch(query);
  };

  const handleQuick = (q: string) => {
    setQuery(q);
    void runSearch(q);
  };

  const readyIds = new Set(library.map((track) => track.id));

  const handleAdd = async (item: SearchResult) => {
    if (addingId) return;
    setAddError(null);
    if (readyIds.has(item.id)) {
      navigate(`/play/${item.id}`);
      return;
    }
    setAddingId(item.id);
    savePendingHint(item.id, {
      title: item.displayTitle || item.title,
      artist: item.channel,
      thumbnail: item.thumbnail,
      duration: item.duration,
      url: item.url,
    });
    try {
      const job = await api.addTrack(item.url);
      if (job.status === "ready") {
        navigate(`/play/${item.id}`);
      } else {
        navigate(`/processing/${item.id}`);
      }
    } catch (error) {
      setAddingId(null);
      setAddError(error instanceof Error ? error.message : "เริ่มสร้างเพลงไม่สำเร็จ");
    }
  };

  const handleDelete = async (track: Track) => {
    if (track.demo) return;
    if (confirmDelete !== track.id) {
      setConfirmDelete(track.id);
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
      confirmTimer.current = window.setTimeout(() => setConfirmDelete(null), 3200);
      return;
    }
    if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    setConfirmDelete(null);
    setDeletingId(track.id);
    setLibraryError(null);
    try {
      await api.deleteTrack(track.id);
      setLibrary((current) => current.filter((entry) => entry.id !== track.id));
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : "ลบเพลงไม่สำเร็จ");
    } finally {
      setDeletingId(null);
    }
  };

  const focusSearch = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.setTimeout(() => inputRef.current?.focus(), 350);
  };

  const scrollToLibrary = () => document.getElementById("library")?.scrollIntoView({ behavior: "smooth", block: "start" });

  const statusPill =
    health === null ? (
      <span className="nav-pill nav-pill--loading">
        <span className="dot" /> กำลังเชื่อมต่อ
      </span>
    ) : health === "offline" ? (
      <span className="nav-pill nav-pill--offline">
        <span className="dot" /> ออฟไลน์
      </span>
    ) : (
      <span className={`nav-pill ${health.ok ? "nav-pill--online" : "nav-pill--offline"}`} title={health.separator?.device}>
        <span className="dot" /> {health.ok ? (health.separator?.cuda ? "AI GPU พร้อม" : "AI CPU พร้อม") : "ไม่พร้อม"}
      </span>
    );

  return (
    <div className="home">
      <div className="home-bg" aria-hidden="true">
        <span className="bg-sun" />
        <span className="bg-grid" />
        <span className="bg-glow bg-glow--pink" />
        <span className="bg-glow bg-glow--cyan" />
      </div>

      <header className="home-top">
        <div className="container home-top-inner">
          <Logo onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} />
          <nav className="home-nav" aria-label="เมนูหลัก">
            <button type="button" className="nav-link nav-link--accent" onClick={focusSearch}>
              <Search size={16} /> ค้นหาเพลง
            </button>
            <button type="button" className="nav-link" onClick={scrollToLibrary}>
              <Headphones size={16} /> ห้องเพลงของฉัน
              {library.length > 0 && <span className="nav-count">{library.length}</span>}
            </button>
          </nav>
          {statusPill}
        </div>
      </header>

      <main>
        <section className="container hero">
          <div className="hero-copy">
            <div className="hero-kicker">
              <span className="kicker-tag">📼 VCD KARAOKE</span>
              <span>ไทยยุค 90s • AI แยกเสียง</span>
            </div>
            <h1 className="hero-title">
              ยกไมค์ขึ้นมา
              <br />
              <span className="hl-pink">เวทีนี้</span>เป็นของ<span className="hl-gold">คุณ</span>
            </h1>
            <p className="hero-sub">
              วางลิงก์หรือค้นหาเพลงจาก YouTube แล้วให้ AI แยกเสียงร้องกับเครื่องดนตรีออกเป็น 6 แทร็ก
              ปรับคีย์ ตัดเสียงร้อง มิกซ์เองได้ทุกชิ้น พร้อมเนื้อร้องวิ่งแบบคาราโอเกะไทยสไตล์วิดีโอซีดี
            </p>

            <form className="search-box" onSubmit={handleSubmit} role="search">
              <div className="search-input-wrap">
                <Youtube size={22} className="search-yt" aria-hidden="true" />
                <input
                  ref={inputRef}
                  className="search-input"
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  placeholder="ค้นหาชื่อเพลง นักร้อง หรือวางลิงก์ YouTube"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  aria-label="ค้นหาเพลงหรือวางลิงก์ YouTube"
                  maxLength={300}
                />
              </div>
              <button type="submit" className="btn btn-primary search-btn" disabled={searching}>
                {searching ? <LoaderCircle size={20} className="spin" /> : <Search size={20} />}
                <span>{searching ? "กำลังค้นหา..." : "ค้นหาเพลง"}</span>
              </button>
            </form>

            <div className="quick-row" aria-label="คำค้นยอดนิยม">
              <span className="quick-label">ลองค้นหา</span>
              {QUICK_SEARCHES.map((item) => (
                <button key={item} type="button" className="quick-chip" onClick={() => handleQuick(item)} disabled={searching}>
                  {item}
                </button>
              ))}
            </div>

            <div className="hero-stats">
              <span className="stat-chip">
                <ScissorsIcon /> ตัดเสียงร้องเป๊ะ
              </span>
              <span className="stat-chip">
                <SlidersHorizontal size={15} /> คีย์ −6 ถึง +6
              </span>
              <span className="stat-chip">
                <Captions size={15} /> เนื้อร้องวิ่งซิงก์
              </span>
              <span className="stat-chip">
                <MonitorSmartphone size={15} /> มือถือ • iPad • PC
              </span>
            </div>
          </div>

          <div className="hero-art" aria-hidden="true">
            <div className="hero-sun" />
            <div className="hero-tv">
              <div className="tv-bar">
                <span className="tv-bar-left">
                  <span className="tv-dot" /> VCD KARAOKE
                </span>
                <span className="tv-bar-right">STEREO • 90</span>
              </div>
              <div className="tv-screen">
                <div className="tv-screen-bg" />
                <div className="tv-topline">ไมค์ทอง 90 เสนอ</div>
                <div className="tv-lyric">
                  <span>อยากร้อง</span>
                  <span className="tv-lyric-sung">เพลงนี้</span>
                  <span>ให้เธอได้ฟัง</span>
                </div>
                <div className="tv-sub">♪ เพลงเดโมต้นฉบับสไตล์ไทยยุค 90</div>
                <div className="tv-corner tv-corner--tl" />
                <div className="tv-corner tv-corner--tr" />
                <div className="tv-corner tv-corner--bl" />
                <div className="tv-corner tv-corner--br" />
              </div>
              <div className="tv-controls">
                <span className="tv-knob" />
                <span className="tv-knob tv-knob--small" />
                <span className="tv-vents" />
                <span className="tv-controls-text">PLAY ▸</span>
              </div>
            </div>

            <div className="hero-cassette">
              <div className="cassette-label">
                <span className="cassette-side">A</span>
                <div>
                  <strong>MIKE THONG 90</strong>
                  <small>ORIGINAL KARAOKE MIX</small>
                </div>
              </div>
              <div className="cassette-window">
                <span className="reel reel--left" />
                <span className="tape-line" />
                <span className="reel reel--right" />
              </div>
              <div className="cassette-bottom">C-90 • THAI KARAOKE • 1990s</div>
            </div>

            <div className="hero-eq">
              {Array.from({ length: 18 }).map((_, index) => (
                <span key={index} style={{ animationDelay: `${(index % 9) * 0.11}s`, height: `${22 + ((index * 17) % 46)}%` }} />
              ))}
            </div>

            <div className="float-card float-card--1">
              <span className="float-ico float-ico--pink">
                <MicVocal size={18} />
              </span>
              <div>
                <strong>ตัดเสียงร้อง</strong>
                <small>เหลือดนตรีเต็มวง</small>
              </div>
            </div>
            <div className="float-card float-card--2">
              <span className="float-ico float-ico--cyan">
                <Layers size={18} />
              </span>
              <div>
                <strong>แยก 6 แทร็ก</strong>
                <small>ร้อง • กลอง • เบส • กีตาร์ • เปียโน • อื่น ๆ</small>
              </div>
            </div>
            <div className="float-card float-card--3">
              <span className="float-ico float-ico--gold">
                <SlidersHorizontal size={18} />
              </span>
              <div>
                <strong>ปรับคีย์ได้ทันที</strong>
                <small>เสียงไม่เพี้ยน ความเร็วคงเดิม</small>
              </div>
            </div>
          </div>
        </section>

        <section className={`container section results-section ${hasSearched ? "is-visible" : ""}`} ref={resultsRef} aria-live="polite">
          {(hasSearched || searching) && (
            <>
              <div className="section-head">
                <div>
                  <p className="eyebrow">
                    <Youtube size={15} /> FROM YOUTUBE
                  </p>
                  <h2 className="section-title">
                    {searching ? "กำลังควานหาเพลง..." : `ผลการค้นหา “${lastQuery}”`}
                  </h2>
                </div>
                {!searching && results.length > 0 && (
                  <span className="section-badge">
                    <CheckCircle2 size={15} /> พบ {results.length} เพลง
                  </span>
                )}
              </div>

              {searchError && (
                <div className="alert alert-error" role="alert">
                  <AlertCircle size={19} />
                  <div>
                    <strong>ค้นหาไม่สำเร็จ</strong>
                    <p>{searchError}</p>
                  </div>
                </div>
              )}
              {addError && (
                <div className="alert alert-error" role="alert">
                  <AlertCircle size={19} />
                  <div>
                    <strong>เริ่มสร้างเพลงไม่สำเร็จ</strong>
                    <p>{addError}</p>
                  </div>
                </div>
              )}

              {searching ? (
                <div className="result-grid" aria-label="กำลังค้นหา">
                  {Array.from({ length: 6 }).map((_, index) => (
                    <div className="track-card skeleton-card" key={index}>
                      <div className="skeleton skeleton-thumb" />
                      <div className="track-body">
                        <div className="skeleton skeleton-line" style={{ width: "86%" }} />
                        <div className="skeleton skeleton-line skeleton-line--short" style={{ width: "52%" }} />
                        <div className="skeleton skeleton-btn" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : results.length > 0 ? (
                <>
                  <div className="search-note">
                    <Sparkles size={15} />
                    <span>
                      เลือกเพลงที่ใช่ แล้วกด <strong>“สร้างคาราโอเกะ”</strong> — ระบบจะดึงเสียงและเนื้อร้องจาก YouTube
                      แล้วใช้ AI แยกเป็น 6 แทร็กให้อัตโนมัติ (ครั้งแรกอาจใช้เวลา 1–2 นาที)
                    </span>
                  </div>
                  <div className="result-grid">
                    {results.map((item, index) => {
                      const isReady = readyIds.has(item.id);
                      const isAdding = addingId === item.id;
                      return (
                        <article className="track-card" key={item.id} style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}>
                          <div className="thumb-wrap">
                            <img
                              className="thumb-img"
                              src={item.thumbnail}
                              alt=""
                              loading="lazy"
                              onError={(event) => {
                                event.currentTarget.src = `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
                              }}
                            />
                            <span className="thumb-yt">
                              <Youtube size={14} /> YouTube
                            </span>
                            {item.duration > 0 && (
                              <span className="thumb-duration">
                                <Clock size={12} /> {formatDuration(item.duration)}
                              </span>
                            )}
                            {isReady && (
                              <span className="thumb-ready">
                                <CheckCircle2 size={13} /> พร้อมร้องแล้ว
                              </span>
                            )}
                          </div>
                          <div className="track-body">
                            <h3 className="track-title" title={item.title}>
                              {item.displayTitle || item.title}
                            </h3>
                            <p className="track-channel">{item.channel}</p>
                            <button
                              type="button"
                              className={`btn ${isReady ? "btn-secondary" : "btn-primary"} track-action`}
                              onClick={() => void handleAdd(item)}
                              disabled={addingId !== null}
                            >
                              {isAdding ? <LoaderCircle size={18} className="spin" /> : isReady ? <Play size={18} fill="currentColor" /> : <MicVocal size={18} />}
                              <span>{isAdding ? "กำลังเริ่ม..." : isReady ? "เปิดเพลงนี้" : "สร้างคาราโอเกะ"}</span>
                              {!isAdding && <ArrowUpRight size={16} className="action-arrow" />}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </>
              ) : (
                !searchError && (
                  <div className="empty-state">
                    <div className="empty-ico">
                      <Search size={28} />
                    </div>
                    <h3>ไม่เจอเพลงที่ตรงใจเลย</h3>
                    <p>ลองพิมพ์ชื่อเพลงหรือนักร้องให้สั้นลง หรือวางลิงก์ YouTube ของเพลงนั้นโดยตรง</p>
                  </div>
                )
              )}
            </>
          )}
        </section>

        <section className="container section library-section" id="library">
          <div className="section-head">
            <div>
              <p className="eyebrow">
                <Headphones size={15} /> YOUR KARAOKE ROOM
              </p>
              <h2 className="section-title">ห้องเพลงของฉัน</h2>
              <p className="section-desc">เพลงที่แยกเสียงเสร็จแล้ว พร้อมขึ้นเวทีได้ทันที — เก็บไว้ในเซิร์ฟเวอร์ของคุณเอง</p>
            </div>
            <div className="section-head-actions">
              {library.length > 0 && <span className="section-badge section-badge--pink">{library.length} เพลง</span>}
              <button type="button" className="icon-btn icon-btn--soft" onClick={() => void loadLibrary()} aria-label="รีเฟรชห้องเพลง" title="รีเฟรชห้องเพลง">
                <RefreshCw size={17} />
              </button>
            </div>
          </div>

          {libraryError && (
            <div className="alert alert-error" role="alert">
              <AlertCircle size={19} />
              <div>
                <strong>ห้องเพลงมีปัญหา</strong>
                <p>{libraryError}</p>
              </div>
            </div>
          )}

          {libraryLoading ? (
            <div className="library-grid">
              {Array.from({ length: 3 }).map((_, index) => (
                <div className="lib-card lib-card--skeleton" key={index}>
                  <div className="skeleton lib-skeleton-cover" />
                  <div className="lib-info">
                    <div className="skeleton skeleton-line" style={{ width: "72%" }} />
                    <div className="skeleton skeleton-line skeleton-line--short" />
                  </div>
                </div>
              ))}
            </div>
          ) : library.length === 0 ? (
            <div className="empty-state empty-state--library">
              <div className="empty-ico">
                <Disc3 size={28} />
              </div>
              <h3>ห้องเพลงยังว่างอยู่</h3>
              <p>ค้นหาเพลงจาก YouTube ด้านบน แล้วเพลงแรกของคุณจะมาอยู่ตรงนี้</p>
              <button type="button" className="btn btn-primary" onClick={focusSearch}>
                <Search size={18} /> ไปค้นหาเพลง
              </button>
            </div>
          ) : (
            <div className="library-grid">
              {library.map((track) => {
                const isDemo = Boolean(track.demo);
                const confirming = confirmDelete === track.id;
                const deleting = deletingId === track.id;
                return (
                  <article className={`lib-card ${isDemo ? "lib-card--demo" : ""}`} key={track.id}>
                    <button type="button" className="lib-cover" onClick={() => navigate(`/play/${track.id}`)} aria-label={`เปิดเพลง ${track.title}`}>
                      <img
                        src={mediaUrl(track.thumbnail)}
                        alt=""
                        loading="lazy"
                        onError={(event) => {
                          event.currentTarget.src = `https://i.ytimg.com/vi/${track.id}/hqdefault.jpg`;
                        }}
                      />
                      <span className="lib-play">
                        <Play size={22} fill="currentColor" />
                      </span>
                      {isDemo && <span className="lib-cover-badge">เดโมต้นฉบับ</span>}
                      <span className="lib-duration">{formatDuration(track.duration)}</span>
                    </button>
                    <div className="lib-info">
                      <div className="lib-info-top">
                        <h3 className="lib-title">{track.title}</h3>
                        <p className="lib-artist">{track.artist}</p>
                      </div>
                      <div className="lib-tags">
                        <span className="tag tag--pink">
                          <Layers size={12} /> 6 แทร็ก
                        </span>
                        {track.hasLyrics ? (
                          <span className="tag tag--cyan">
                            <Captions size={12} /> เนื้อร้อง {track.lyrics.length} ท่อน
                          </span>
                        ) : (
                          <span className="tag tag--muted">ยังไม่มีเนื้อร้อง</span>
                        )}
                        {isDemo && (
                          <span className="tag tag--gold">
                            <Sparkles size={12} /> ต้นฉบับสังเคราะห์
                          </span>
                        )}
                      </div>
                      <div className="lib-actions">
                        <button type="button" className="btn btn-primary btn-sm lib-open" onClick={() => navigate(`/play/${track.id}`)}>
                          <MicVocal size={16} /> ขึ้นเวทีร้อง
                        </button>
                        {!isDemo && (
                          <button
                            type="button"
                            className={`btn btn-sm lib-delete ${confirming ? "lib-delete--confirm" : "btn-ghost"}`}
                            onClick={() => void handleDelete(track)}
                            disabled={deleting}
                            title="ลบเพลงออกจากห้องเพลง"
                          >
                            {deleting ? <LoaderCircle size={15} className="spin" /> : <Trash2 size={15} />}
                            {deleting ? "กำลังลบ..." : confirming ? "กดอีกครั้งเพื่อลบ" : "ลบ"}
                          </button>
                        )}
                        {track.sourceUrl && (
                          <a className="icon-btn icon-btn--soft lib-source" href={track.sourceUrl} target="_blank" rel="noreferrer" title="เปิดต้นฉบับบน YouTube" aria-label="เปิดต้นฉบับบน YouTube">
                            <ExternalLink size={16} />
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="container section features-section">
          <div className="section-head section-head--center">
            <div>
              <p className="eyebrow">
                <Disc3 size={15} /> THE FULL KARAOKE EXPERIENCE
              </p>
              <h2 className="section-title">ไม่ใช่แค่ตัดเสียงร้อง</h2>
              <p className="section-desc">ครบทุกอย่างที่เวทีคาราโอเกะยุค 90s ควรมี — แต่ทำได้ในเบราว์เซอร์เดียว</p>
            </div>
          </div>
          <div className="features-grid">
            <article className="feature-card feature-card--pink">
              <span className="feature-num">01</span>
              <span className="feature-icon">
                <Layers size={24} />
              </span>
              <h3>แยก 6 แทร็กด้วย AI</h3>
              <p>เสียงร้องนำ กลอง เบส กีตาร์ เปียโน และเครื่องดนตรีอื่น ๆ แยกออกจากกันจริง เพื่อให้คุณควบคุมได้ทุกชิ้น</p>
            </article>
            <article className="feature-card feature-card--gold">
              <span className="feature-num">02</span>
              <span className="feature-icon">
                <SlidersHorizontal size={24} />
              </span>
              <h3>ตัดเสียงร้อง &amp; ปรับคีย์</h3>
              <p>ปิดเสียงร้องนำเพื่อร้องเอง หรือเพิ่มลดคีย์ได้ตั้งแต่ −6 ถึง +6 ครึ่งเสียง โดยความเร็วเพลงไม่เปลี่ยน</p>
            </article>
            <article className="feature-card feature-card--cyan">
              <span className="feature-num">03</span>
              <span className="feature-icon">
                <Captions size={24} />
              </span>
              <h3>เนื้อร้องวิ่งสไตล์ VCD 90s</h3>
              <p>ตัวอักษรไทยตัวหนา ขอบดำ ไล่สีชมพูทองตามจังหวะ ดึงเนื้อร้องซิงก์จาก YouTube หรือวางไฟล์ LRC เองก็ได้</p>
            </article>
            <article className="feature-card feature-card--mint">
              <span className="feature-num">04</span>
              <span className="feature-icon">
                <MonitorSmartphone size={24} />
              </span>
              <h3>มือถือ iPad และ PC</h3>
              <p>ออกแบบให้เล่นได้ทุกขนาดหน้าจอ แตะง่ายบนมือถือ ใช้คีย์ลัดสะดวกบนคอม และติดตั้งเป็นแอปบนหน้าจอโฮมได้</p>
            </article>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <Logo small />
            <p>คาราโอเกะไทย ดิจิทัล สไตล์วิดีโอซีดี — ทำขึ้นเพื่อการฝึกซ้อมและความบันเทิงส่วนตัว</p>
          </div>
          <div className="footer-note">
            <p>
              <strong>หมายเหตุเรื่องลิขสิทธิ์:</strong> เพลงและเนื้อร้องจาก YouTube เป็นสิทธิ์ของเจ้าของต้นฉบับแต่ละราย
              แอปนี้ไม่ได้เก็บไฟล์เพลงไว้ในโค้ด และโปรดใช้ตามข้อกำหนดการใช้งานของ YouTube
            </p>
            <p className="footer-tech">Web Audio • SoundTouchJS • Demucs 6-stem • FastAPI • React</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function ScissorsIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="6" r="3" />
      <circle cx="6" cy="18" r="3" />
      <path d="M8.12 8.12 20 20M14.8 14.8 20 4M8.12 15.88 12 12" />
    </svg>
  );
}
