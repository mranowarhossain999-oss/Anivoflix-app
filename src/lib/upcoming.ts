import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";
import { tmdbGet } from "./tmdb";

// Upcoming movies and series from TMDB for Indian, Korean, Japanese, Chinese,
// Filipino and Thai productions, plus Japanese anime series. TMDB has no
// reliable dubbing information, so the admin adds the Hindi / Bangla Dubbed
// tags by hand.

const ANIMATION = "16";
/** Items kept per country, per type (movie / series), so no single country floods the row. */
const PER_GROUP = 4;
/** Items kept for anime series. */
const ANIME_LIMIT = 8;

// Countries to include, as TMDB original-language codes (pipe = OR).
const GROUPS: { languages: string; excludeAnimation?: boolean }[] = [
  { languages: "hi|bn|ta|te|ml|kn|mr|pa|gu" }, // Indian
  { languages: "ko" }, // Korean
  { languages: "ja", excludeAnimation: true }, // Japanese (animated series are fetched as Anime below)
  { languages: "zh|cn" }, // Chinese
  { languages: "tl" }, // Filipino
  { languages: "th" }, // Thai
];

export const DUB_OPTIONS = ["Hindi", "Bangla"] as const;
export type Dub = (typeof DUB_OPTIONS)[number];

export type UpcomingItem = {
  key: string;
  kind: "Movie" | "Series" | "Anime";
  title: string;
  date: string; // YYYY-MM-DD
  poster: string;
  language: string; // original language name, e.g. "Korean"
};

export type UpcomingSettings = {
  dubs: Record<string, Dub[]>;
  hidden: string[];
};

const EMPTY: UpcomingSettings = { dubs: {}, hidden: [] };

const LANGUAGE_NAMES: Record<string, string> = {
  hi: "Hindi",
  bn: "Bengali",
  ta: "Tamil",
  te: "Telugu",
  ml: "Malayalam",
  kn: "Kannada",
  mr: "Marathi",
  pa: "Punjabi",
  gu: "Gujarati",
  ko: "Korean",
  ja: "Japanese",
  zh: "Chinese",
  cn: "Cantonese",
  tl: "Filipino",
  th: "Thai",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Today and the last day of the current month (visitor's local time), as YYYY-MM-DD. */
function monthRange() {
  const now = new Date();
  const month = `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return { from: `${month}-${pad(now.getDate())}`, to: `${month}-${pad(lastDay)}` };
}

async function discover(
  type: "movie" | "tv",
  opts: { languages: string; genres?: string; excludeGenres?: string; limit: number; anime?: boolean },
): Promise<UpcomingItem[]> {
  const dateField = type === "movie" ? "primary_release_date" : "first_air_date";
  const { from, to } = monthRange();
  const params: Record<string, string> = {
    with_original_language: opts.languages,
    include_adult: "false",
    language: "en-US",
    sort_by: "popularity.desc",
    [`${dateField}.gte`]: from,
    [`${dateField}.lte`]: to,
    page: "1",
  };
  if (opts.genres) params.with_genres = opts.genres;
  if (opts.excludeGenres) params.without_genres = opts.excludeGenres;

  const data = await tmdbGet(`/discover/${type}`, params);
  return (data.results || [])
    .map((r: any): UpcomingItem => ({
      key: `${type}-${r.id}`,
      kind: opts.anime ? "Anime" : type === "movie" ? "Movie" : "Series",
      title: (type === "movie" ? r.title : r.name) || "",
      date: (type === "movie" ? r.release_date : r.first_air_date) || "",
      poster: r.poster_path ? `https://image.tmdb.org/t/p/w342${r.poster_path}` : "",
      language: LANGUAGE_NAMES[r.original_language] ?? String(r.original_language ?? "").toUpperCase(),
    }))
    .filter((i: UpcomingItem) => i.title && i.date >= from && i.date <= to && i.poster)
    .slice(0, opts.limit);
}

export async function fetchUpcoming(): Promise<UpcomingItem[]> {
  const requests: Promise<UpcomingItem[]>[] = [];
  for (const g of GROUPS) {
    const base = { languages: g.languages, limit: PER_GROUP };
    // Movies keep every genre (animation included). For Japanese series, animation is
    // left out here because the anime request below already covers it.
    requests.push(
      discover("movie", base),
      discover("tv", { ...base, excludeGenres: g.excludeAnimation ? ANIMATION : undefined }),
    );
  }
  // Anime series: Japanese animation, TV only
  requests.push(discover("tv", { languages: "ja", genres: ANIMATION, limit: ANIME_LIMIT, anime: true }));

  const results = await Promise.allSettled(requests);
  if (results.every((r) => r.status === "rejected")) throw new Error("Failed to load upcoming list");

  const seen = new Set<string>();
  return results
    .flatMap((r) => (r.status === "fulfilled" ? r.value : []))
    .filter((i) => (seen.has(i.key) ? false : (seen.add(i.key), true)))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function fetchUpcomingSettings(): Promise<UpcomingSettings> {
  const snap = await getDoc(doc(db, "site_settings", "upcoming"));
  if (!snap.exists()) return EMPTY;
  const d = snap.data();
  return { dubs: d.dubs ?? {}, hidden: Array.isArray(d.hidden) ? d.hidden : [] };
}

export async function saveUpcomingSettings(s: UpcomingSettings) {
  await setDoc(doc(db, "site_settings", "upcoming"), { ...s, updated_at: serverTimestamp() });
}

export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// ───────────── Upcoming detail page ─────────────

const TMDB_IMG = "https://image.tmdb.org/t/p";

export type UpcomingDetail = {
  tmdbType: "movie" | "tv";
  kind: "Movie" | "Series" | "Anime";
  title: string;
  originalTitle: string;
  tagline: string;
  overview: string;
  status: string;
  rating: number | null;
  releaseDate: string;
  language: string;
  countries: string[];
  genres: string[];
  runtime: number | null;
  poster: string;
  backdrop: string;
  trailerUrl: string;
  networks: { name: string; logo: string }[];
  providers: { name: string; logo: string }[];
  totalEpisodes: number;
  totalSeasons: number;
  seasonNumber: number | null;
  nextEpisode: { season: number; number: number; date: string } | null;
  episodes: { number: number; name: string; date: string }[];
  cast: { name: string; character: string; photo: string }[];
};

function regionName(code: string) {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase()) || code;
  } catch {
    return code;
  }
}

export async function fetchUpcomingDetail(type: "movie" | "tv", id: string): Promise<UpcomingDetail> {
  const isMovie = type === "movie";
  const d = await tmdbGet(`/${type}/${id}`, {
    language: "en-US",
    append_to_response: "videos,credits,watch/providers",
    include_video_language: "en,null,hi,bn,ko,ja,zh,th,tl,ta,te,ml",
  });

  const logo = (p?: string) => (p ? `${TMDB_IMG}/w92${p}` : "");
  const todayIso = new Date().toISOString().slice(0, 10);

  // Genres ("Action & Adventure" is split into single genres)
  const genres: string[] = [];
  for (const g of d.genres || []) {
    for (const part of String(g?.name ?? "").split("&")) {
      const n = part.trim();
      if (n && !genres.includes(n)) genres.push(n);
    }
  }

  const isAnime = !isMovie && d.original_language === "ja" && (d.genres || []).some((g: any) => g.id === 16);

  // Trailer (YouTube)
  const vids = (d.videos?.results || []).filter((v: any) => v.site === "YouTube");
  const trailer = vids.find((v: any) => v.type === "Trailer") ?? vids.find((v: any) => v.type === "Teaser");

  // Streaming platforms (Bangladesh, India, US first, then any other region)
  const prov = d["watch/providers"]?.results || {};
  const providers: { name: string; logo: string }[] = [];
  for (const region of ["BD", "IN", "US", "GB", ...Object.keys(prov)]) {
    for (const p of prov[region]?.flatrate || []) {
      if (providers.some((x) => x.name === p.provider_name)) continue;
      providers.push({ name: p.provider_name, logo: logo(p.logo_path) });
    }
  }

  const networks = (d.networks || []).map((n: any) => ({ name: n.name, logo: logo(n.logo_path) }));

  // Episode schedule (TV only)
  let episodes: { number: number; name: string; date: string }[] = [];
  let seasonNumber: number | null = null;
  if (!isMovie) {
    const seasons = (d.seasons || []).filter((s: any) => s.season_number > 0);
    const pick: number =
      d.next_episode_to_air?.season_number ??
      seasons.find((s: any) => !s.air_date || s.air_date >= todayIso)?.season_number ??
      seasons[seasons.length - 1]?.season_number ??
      1;
    try {
      const s = await tmdbGet(`/tv/${id}/season/${pick}`, { language: "en-US" });
      episodes = (s.episodes || []).map((e: any) => ({
        number: e.episode_number,
        name: e.name || `Episode ${e.episode_number}`,
        date: e.air_date || "",
      }));
      seasonNumber = pick;
    } catch {
      /* season details not available yet */
    }
  }

  const nextRaw = d.next_episode_to_air;
  const nextEpisode = nextRaw
    ? { season: nextRaw.season_number, number: nextRaw.episode_number, date: nextRaw.air_date || "" }
    : (() => {
        const e = episodes.find((x) => x.date && x.date >= todayIso);
        return e && seasonNumber ? { season: seasonNumber, number: e.number, date: e.date } : null;
      })();

  const countryCodes: string[] = isMovie ? [] : d.origin_country || [];
  const countries = countryCodes.length
    ? countryCodes.map(regionName)
    : (d.production_countries || []).map((c: any) => c.name).filter(Boolean);

  return {
    tmdbType: type,
    kind: isMovie ? "Movie" : isAnime ? "Anime" : "Series",
    title: (isMovie ? d.title : d.name) || "",
    originalTitle: (isMovie ? d.original_title : d.original_name) || "",
    tagline: d.tagline || "",
    overview: d.overview || "",
    status: d.status || "",
    rating: typeof d.vote_average === "number" && d.vote_average > 0 ? Math.round(d.vote_average * 10) / 10 : null,
    releaseDate: (isMovie ? d.release_date : d.first_air_date) || "",
    language: LANGUAGE_NAMES[d.original_language] ?? String(d.original_language ?? "").toUpperCase(),
    countries,
    genres,
    runtime: (isMovie ? d.runtime : d.episode_run_time?.[0] || d.last_episode_to_air?.runtime) || null,
    poster: d.poster_path ? `${TMDB_IMG}/w500${d.poster_path}` : "",
    backdrop: d.backdrop_path ? `${TMDB_IMG}/w1280${d.backdrop_path}` : "",
    trailerUrl: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : "",
    networks,
    providers: providers.slice(0, 10),
    totalEpisodes: Math.max(d.number_of_episodes || 0, episodes.length),
    totalSeasons: d.number_of_seasons || 0,
    seasonNumber,
    nextEpisode,
    episodes,
    cast: (d.credits?.cast || []).slice(0, 20).map((c: any) => ({
      name: c.name,
      character: c.character || "",
      photo: c.profile_path ? `${TMDB_IMG}/w185${c.profile_path}` : "",
    })),
  };
}
