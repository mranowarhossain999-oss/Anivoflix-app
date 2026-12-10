// Country + Genre for a post, straight from TMDB.
//
// Order of lookup:
//   1. values already saved on the post (admin > TMDB Auto Fill)
//   2. this browser's local cache
//   3. live TMDB request (by saved tmdb_id, or matched by title + year)
// So EVERY post gets its country and genres automatically, even before
// Auto Fill has been run, and the result is remembered for next time.

import { fetchTmdbMeta, matchTmdb, hasTmdbKey, type TmdbMeta } from "@/lib/tmdb";

type Postish = {
  id: string;
  title: string;
  year?: number | null;
  type?: string;
  tmdb_id?: number | null;
  tmdb_type?: "movie" | "tv" | null;
  tmdb_genres?: string[];
  tmdb_countries?: string[];
};

const LS_KEY = "anivoflix_tmdb_meta_v1";
const memory = new Map<string, TmdbMeta | null>();
const inflight = new Map<string, Promise<TmdbMeta | null>>();
let loadedLs = false;

const loadLs = () => {
  if (loadedLs) return;
  loadedLs = true;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, TmdbMeta>;
    Object.entries(obj).forEach(([k, v]) => memory.set(k, v));
  } catch {
    /* ignore */
  }
};

let saveTimer: ReturnType<typeof setTimeout> | null = null;
const saveLs = () => {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const obj: Record<string, TmdbMeta> = {};
      memory.forEach((v, k) => {
        if (v) obj[k] = v;
      });
      localStorage.setItem(LS_KEY, JSON.stringify(obj));
    } catch {
      /* ignore */
    }
  }, 800);
};

const saved = (m: Postish): TmdbMeta | null => {
  const genres = Array.isArray(m.tmdb_genres) ? m.tmdb_genres : [];
  const countries = Array.isArray(m.tmdb_countries) ? m.tmdb_countries : [];
  return genres.length || countries.length ? { genres, countries } : null;
};

/** Instant lookup: saved value or local cache only (no network). */
export function getCachedMeta(m: Postish): TmdbMeta | null {
  loadLs();
  return saved(m) || memory.get(m.id) || null;
}

/** Full lookup (may call TMDB). Resolves to null when nothing confident was found. */
export function resolveMeta(m: Postish): Promise<TmdbMeta | null> {
  const cached = getCachedMeta(m);
  if (cached) return Promise.resolve(cached);
  if (!hasTmdbKey() || !m.title) return Promise.resolve(null);

  const running = inflight.get(m.id);
  if (running) return running;

  const job = (async () => {
    try {
      let mediaType = m.tmdb_type || null;
      let tmdbId = m.tmdb_id || null;
      if (!mediaType || !tmdbId) {
        const match = await matchTmdb(m.title, m.year ?? null, m.type || "Series");
        if (!match) {
          return null;
        }
        mediaType = match.mediaType;
        tmdbId = match.id;
      }
      const meta = await fetchTmdbMeta(mediaType, tmdbId);
      memory.set(m.id, meta);
      saveLs();
      return meta;
    } catch {
      return null; // network / rate limit: try again next visit
    } finally {
      inflight.delete(m.id);
    }
  })();
  inflight.set(m.id, job);
  return job;
}
