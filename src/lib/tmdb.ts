// TMDB (The Movie Database) helper — used by the admin panel to auto-fill
// year, rating, poster and backdrop when a title is typed.
//
// API key: put it in .env as VITE_TMDB_API_KEY=xxxxxxxx (build-time variable),
// or paste it into TMDB_API_KEY_FALLBACK below.
// Both a v3 API key (32 chars) and a v4 "Read Access Token" (starts with "eyJ") work.

const TMDB_API_KEY_FALLBACK = "756104f13b53740e56393deb93f68d1f";

const API_KEY: string =
  ((import.meta as any).env?.VITE_TMDB_API_KEY as string | undefined)?.trim() ||
  TMDB_API_KEY_FALLBACK;

const API_BASE = "https://api.themoviedb.org/3";
const IMG_BASE = "https://image.tmdb.org/t/p";

export type TmdbResult = {
  id: number;
  mediaType: "movie" | "tv";
  title: string;
  year: number | null;
  rating: number | null;
  overview: string;
  poster_url: string | null;
  backdrop_url: string | null;
  poster_thumb: string | null;
};

export const hasTmdbKey = () => API_KEY.length > 0;

const buildUrl = (path: string, params: Record<string, string>) => {
  const url = new URL(`${API_BASE}${path}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  // v4 read-access tokens go in the header, v3 keys go in the query string.
  if (!API_KEY.startsWith("eyJ")) url.searchParams.set("api_key", API_KEY);
  return url.toString();
};

const buildInit = (signal?: AbortSignal): RequestInit => ({
  signal,
  headers: API_KEY.startsWith("eyJ")
    ? { Authorization: `Bearer ${API_KEY}`, accept: "application/json" }
    : { accept: "application/json" },
});

/**
 * Search TMDB. `Movie` content searches movies; everything else
 * (Series, Anime, Serial, TV Show, ...) searches TV shows.
 */
export async function searchTmdb(
  query: string,
  contentType: string,
  signal?: AbortSignal,
): Promise<TmdbResult[]> {
  const q = query.trim();
  if (!q || !hasTmdbKey()) return [];

  const mediaType: "movie" | "tv" = contentType === "Movie" ? "movie" : "tv";
  const res = await fetch(
    buildUrl(`/search/${mediaType}`, { query: q, include_adult: "false", language: "en-US", page: "1" }),
    buildInit(signal),
  );
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  const data = await res.json();

  return (data.results || []).slice(0, 8).map((r: any): TmdbResult => {
    const date: string = (mediaType === "movie" ? r.release_date : r.first_air_date) || "";
    const year = date ? parseInt(date.slice(0, 4), 10) : NaN;
    const rating = typeof r.vote_average === "number" && r.vote_average > 0
      ? Math.round(r.vote_average * 10) / 10
      : null;
    return {
      id: r.id,
      mediaType,
      title: (mediaType === "movie" ? r.title : r.name) || "",
      year: Number.isFinite(year) ? year : null,
      rating,
      overview: r.overview || "",
      poster_url: r.poster_path ? `${IMG_BASE}/w500${r.poster_path}` : null,
      backdrop_url: r.backdrop_path ? `${IMG_BASE}/w1280${r.backdrop_path}` : null,
      poster_thumb: r.poster_path ? `${IMG_BASE}/w92${r.poster_path}` : null,
    };
  });
}

// ───────────────────────── Cast / credits helpers ─────────────────────────

export type CastMember = {
  id: number; // TMDB person id
  name: string;
  character: string;
  profile_url: string | null;
};

export type PersonCredit = {
  id: number;
  mediaType: "movie" | "tv";
  title: string;
  year: number | null;
};

/** Lower-case title with brackets, season/language words and symbols removed. */
export function normTitle(raw: string): string {
  return (raw || "")
    .toLowerCase()
    .replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, " ")
    .replace(/\b(season|s)\s*\d+\b/g, " ")
    .replace(/\b(bengali|bangla|hindi|korean|english|japanese|dubbed|dub|sub|subbed|full|movie|series|web|hd|18\+)\b/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

const yearOf = (d?: string) => {
  const y = d ? parseInt(d.slice(0, 4), 10) : NaN;
  return Number.isFinite(y) ? y : null;
};

const getJson = async (path: string, params: Record<string, string> = {}, signal?: AbortSignal) => {
  const res = await fetch(buildUrl(path, { language: "en-US", ...params }), buildInit(signal));
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  return res.json();
};

/**
 * Find the TMDB entry for a post by title (+ year when known).
 * Returns null when no confident match exists, so nothing wrong is ever filled in.
 */
export async function matchTmdb(
  title: string,
  year: number | null,
  contentType: string,
  signal?: AbortSignal,
): Promise<TmdbResult | null> {
  if (!hasTmdbKey()) return null;
  const wanted = normTitle(title);
  if (!wanted) return null;
  const cleanQuery = title.replace(/[\(\[\{][^\)\]\}]*[\)\]\}]/g, " ").replace(/\s+/g, " ").trim() || title;

  const order: Array<"Movie" | "Series"> = contentType === "Movie" ? ["Movie", "Series"] : ["Series", "Movie"];
  for (const t of order) {
    const results = await searchTmdb(cleanQuery, t, signal);
    const same = results.filter((r) => normTitle(r.title) === wanted);
    if (!same.length) continue;
    if (year) {
      const hit = same.find((r) => r.year != null && Math.abs(r.year - year) <= 1);
      if (hit) return hit;
      continue; // title matches but the year does not: treat as a different show
    }
    return same[0];
  }
  return null;
}

/** Top-billed cast of a movie / TV show. */
export async function fetchCast(
  mediaType: "movie" | "tv",
  tmdbId: number,
  signal?: AbortSignal,
): Promise<CastMember[]> {
  const data =
    mediaType === "tv"
      ? await getJson(`/tv/${tmdbId}/aggregate_credits`, {}, signal)
      : await getJson(`/movie/${tmdbId}/credits`, {}, signal);
  return (data.cast || [])
    .filter((c: any) => c && c.id && c.name)
    .slice(0, 24)
    .map((c: any): CastMember => ({
      id: c.id,
      name: c.name,
      character: (mediaType === "tv" ? c.roles?.[0]?.character : c.character) || "",
      profile_url: c.profile_path ? `${IMG_BASE}/w185${c.profile_path}` : null,
    }));
}

/** Everything an actor has appeared in (movies + TV). */
export async function fetchPersonCredits(personId: number, signal?: AbortSignal): Promise<PersonCredit[]> {
  const data = await getJson(`/person/${personId}/combined_credits`, {}, signal);
  const seen = new Set<string>();
  const out: PersonCredit[] = [];
  for (const c of data.cast || []) {
    if (c.media_type !== "movie" && c.media_type !== "tv") continue;
    const key = `${c.media_type}:${c.id}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: c.id,
      mediaType: c.media_type,
      title: (c.media_type === "movie" ? c.title : c.name) || "",
      year: yearOf(c.media_type === "movie" ? c.release_date : c.first_air_date),
    });
  }
  return out;
}

// ───────────────────────── Genre / Country helpers ─────────────────────────

export type TmdbMeta = {
  genres: string[];
  countries: string[];
};

let regionNames: Intl.DisplayNames | null = null;
const countryName = (code: string, fallback?: string): string => {
  try {
    if (!regionNames) regionNames = new Intl.DisplayNames(["en"], { type: "region" });
    const n = regionNames.of(code.toUpperCase());
    if (n && n !== code.toUpperCase()) return n;
  } catch {
    /* ignore */
  }
  return fallback || code;
};

/** TMDB genre names like "Action & Adventure" / "Sci-Fi & Fantasy" are split into single genres. */
const splitGenres = (names: string[]): string[] => {
  const out: string[] = [];
  for (const n of names) {
    for (const part of String(n).split("&")) {
      const g = part.trim();
      if (g && !out.includes(g)) out.push(g);
    }
  }
  return out;
};

/** Genres + production country of a movie / TV show (straight from TMDB). */
export async function fetchTmdbMeta(
  mediaType: "movie" | "tv",
  tmdbId: number,
  signal?: AbortSignal,
): Promise<TmdbMeta> {
  const data = await getJson(`/${mediaType}/${tmdbId}`, {}, signal);
  const genres = splitGenres((data.genres || []).map((g: any) => g?.name).filter(Boolean));

  const codes: { code: string; name?: string }[] = [];
  const add = (code?: string, name?: string) => {
    if (!code) return;
    if (!codes.some((c) => c.code.toUpperCase() === code.toUpperCase())) codes.push({ code, name });
  };
  // For TV the origin_country is the real "where is it from"; fall back to production countries.
  if (mediaType === "tv") (data.origin_country || []).forEach((c: string) => add(c));
  if (!codes.length) (data.production_countries || []).forEach((c: any) => add(c?.iso_3166_1, c?.name));

  return { genres, countries: codes.map((c) => countryName(c.code, c.name)) };
}

/** Raw GET against the TMDB API (used by the Upcoming section). */
export async function tmdbGet(path: string, params: Record<string, string>): Promise<any> {
  const res = await fetch(buildUrl(path, params), buildInit());
  if (!res.ok) throw new Error(`TMDB error ${res.status}`);
  return res.json();
}

// ───────────────────────── Details tab (play / download page) ─────────────────────────

export type TmdbDetails = {
  tagline: string;
  originalTitle: string;
  status: string;
  releaseDate: string;
  language: string;
  runtime: number | null;
  totalEpisodes: number;
  totalSeasons: number;
  nextEpisode: { season: number; number: number; date: string } | null;
  seasonNumber: number | null;
  episodes: { number: number; name: string; date: string }[];
  networks: { name: string; logo: string }[];
  providers: { name: string; logo: string }[];
};

const languageName = (code?: string): string => {
  if (!code) return "";
  try {
    const n = new Intl.DisplayNames(["en"], { type: "language" }).of(code);
    if (n && n !== code) return n;
  } catch {
    /* ignore */
  }
  return code.toUpperCase();
};

/** Release date, status, platform, episode counts etc. of a movie / TV show. */
export async function fetchTmdbDetails(
  mediaType: "movie" | "tv",
  tmdbId: number,
  signal?: AbortSignal,
  seasonHint?: number | null,
): Promise<TmdbDetails> {
  const d = await getJson(`/${mediaType}/${tmdbId}`, { append_to_response: "watch/providers" }, signal);
  const logo = (p?: string) => (p ? `${IMG_BASE}/w92${p}` : "");
  const isMovie = mediaType === "movie";

  // Streaming platforms: Bangladesh, India and US first, then any other region.
  const prov = d["watch/providers"]?.results || {};
  const providers: { name: string; logo: string }[] = [];
  for (const region of ["BD", "IN", "US", "GB", ...Object.keys(prov)]) {
    for (const p of prov[region]?.flatrate || []) {
      if (providers.some((x) => x.name === p.provider_name)) continue;
      providers.push({ name: p.provider_name, logo: logo(p.logo_path) });
    }
  }

  // Episode dates of this post's season. The "next episode" is worked out from these
  // dates and today's date, because TMDB's own next_episode_to_air is often out of date.
  const pad = (n: number) => String(n).padStart(2, "0");
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  let episodes: { number: number; name: string; date: string }[] = [];
  let seasonNumber: number | null = null;
  if (!isMovie) {
    const seasons = (d.seasons || []).filter((s: any) => s.season_number > 0);
    const pick: number =
      (seasonHint && seasonHint > 0 ? seasonHint : null) ??
      d.next_episode_to_air?.season_number ??
      d.last_episode_to_air?.season_number ??
      seasons[seasons.length - 1]?.season_number ??
      1;
    try {
      const sd = await getJson(`/tv/${tmdbId}/season/${pick}`, {}, signal);
      episodes = (sd.episodes || []).map((e: any) => ({
        number: e.episode_number,
        name: e.name || `Episode ${e.episode_number}`,
        date: e.air_date || "",
      }));
      seasonNumber = pick;
    } catch {
      /* season details not available */
    }
  }
  // First episode that has not aired yet: a future date, or no date announced yet.
  const upcomingEp = episodes.find((e) => !e.date || e.date > todayIso);
  const nextEpisode =
    upcomingEp && seasonNumber
      ? { season: seasonNumber, number: upcomingEp.number, date: upcomingEp.date }
      : null;

  return {
    tagline: d.tagline || "",
    originalTitle: (isMovie ? d.original_title : d.original_name) || "",
    status: d.status || "",
    releaseDate: (isMovie ? d.release_date : d.first_air_date) || "",
    language: languageName(d.original_language),
    runtime: (isMovie ? d.runtime : d.episode_run_time?.[0] || d.last_episode_to_air?.runtime) || null,
    totalEpisodes: d.number_of_episodes || 0,
    totalSeasons: d.number_of_seasons || 0,
    nextEpisode,
    seasonNumber,
    episodes,
    networks: (d.networks || []).map((n: any) => ({ name: n.name, logo: logo(n.logo_path) })),
    providers: providers.slice(0, 10),
  };
}
