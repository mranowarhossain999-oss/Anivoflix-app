// Always-fresh rating, straight from TMDB.
//
// The rating saved on a post is only a starting value (filled once by Auto Fill).
// Here the live TMDB rating (vote_average) replaces it on screen, so when the rating
// changes on TMDB it changes on the site too, without anyone editing the post.
//
// Lookup order: this browser's cache (refreshed every few hours) -> live TMDB request
// (by saved tmdb_id, or matched by title + year) -> the rating saved on the post.
// If TMDB has no rating for a title yet, the saved rating stays.

import { useEffect, useState } from "react";
import { hasTmdbKey, matchTmdb, tmdbGet } from "@/lib/tmdb";

type Postish = {
  id: string;
  title: string;
  year?: number | null;
  type?: string;
  rating?: number | null;
  tmdb_id?: number | null;
  tmdb_type?: "movie" | "tv" | null;
};

type Entry = { r: number | null; t: number; id?: number; mt?: "movie" | "tv" };

const LS_KEY = "anivoflix_tmdb_rating_v1";
const TTL_MS = 6 * 60 * 60 * 1000; // look again after 6 hours
const MISS_TTL_MS = 60 * 60 * 1000; // no match / no rating yet: try again after 1 hour
const CONCURRENCY = 4;

const memory = new Map<string, Entry>();
const listeners = new Map<string, Set<(r: number | null) => void>>();
const queued = new Set<string>();
const queue: Array<() => Promise<void>> = [];
let running = 0;
let loadedLs = false;

const loadLs = () => {
  if (loadedLs || typeof window === "undefined") return;
  loadedLs = true;
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw) as Record<string, Entry>;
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
      const obj: Record<string, Entry> = {};
      memory.forEach((v, k) => (obj[k] = v));
      localStorage.setItem(LS_KEY, JSON.stringify(obj));
    } catch {
      /* ignore */
    }
  }, 800);
};

const pump = () => {
  while (running < CONCURRENCY && queue.length) {
    const job = queue.shift()!;
    running++;
    job().finally(() => {
      running--;
      pump();
    });
  }
};

const fetchRating = async (m: Postish): Promise<Entry> => {
  const prev = memory.get(m.id);
  let mt: "movie" | "tv" | null = m.tmdb_type || prev?.mt || null;
  let id: number | null = m.tmdb_id || prev?.id || null;
  if (!mt || !id) {
    const match = await matchTmdb(m.title, m.year ?? null, m.type || "Series");
    if (!match) return { r: null, t: Date.now() - (TTL_MS - MISS_TTL_MS) };
    mt = match.mediaType;
    id = match.id;
  }
  const data = await tmdbGet(`/${mt}/${id}`, { language: "en-US" });
  const va = data?.vote_average;
  const r = typeof va === "number" && va > 0 ? Math.round(va * 10) / 10 : null;
  return { r, t: r == null ? Date.now() - (TTL_MS - MISS_TTL_MS) : Date.now(), id, mt };
};

const refresh = (m: Postish) => {
  if (queued.has(m.id)) return;
  queued.add(m.id);
  queue.push(async () => {
    try {
      const entry = await fetchRating(m);
      memory.set(m.id, entry);
      saveLs();
      listeners.get(m.id)?.forEach((fn) => fn(entry.r));
    } catch {
      /* network / rate limit: try again next visit */
    } finally {
      queued.delete(m.id);
    }
  });
  pump();
};

/** Rating to show right now: cached TMDB value when there is one, else the saved one. */
export function getLiveRating(m: Postish | null | undefined): number | null {
  if (!m) return null;
  loadLs();
  const cached = memory.get(m.id);
  if (cached?.r != null) return cached.r;
  return typeof m.rating === "number" && m.rating > 0 ? m.rating : null;
}

/** React hook: shows the TMDB rating and keeps it up to date. */
export function useLiveRating(m: Postish | null | undefined): number | null {
  const [value, setValue] = useState<number | null>(() => getLiveRating(m));
  const id = m?.id;

  useEffect(() => {
    if (!m || !id) return;
    setValue(getLiveRating(m));
    if (!hasTmdbKey() || !m.title) return;

    const set = listeners.get(id) ?? new Set();
    const fn = (r: number | null) => setValue(r ?? getLiveRating(m));
    set.add(fn);
    listeners.set(id, set);

    loadLs();
    const cached = memory.get(id);
    if (!cached || Date.now() - cached.t > TTL_MS) refresh(m);

    return () => {
      set.delete(fn);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, m?.rating, m?.tmdb_id]);

  return value;
}
