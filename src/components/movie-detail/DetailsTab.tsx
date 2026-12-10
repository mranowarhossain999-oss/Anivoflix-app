import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Clock, Film, Globe, Layers, Star, Tv, Volume2 } from "lucide-react";
import { fetchTmdbDetails, matchTmdb } from "@/lib/tmdb";
import { useLiveRating } from "@/lib/tmdbRating";
import { formatDate } from "@/lib/upcoming";
import { cn } from "@/lib/utils";

type Props = {
  movie: any;
  tmdbMeta?: { genres?: string[]; countries?: string[] } | null;
  seasonCount: number;
};

const STATUS_LABEL: Record<string, string> = {
  "Returning Series": "Ongoing",
  Ended: "Completed",
  Canceled: "Canceled",
  Released: "Released",
  "In Production": "In Production",
  "Post Production": "Post Production",
  Planned: "Planned",
};

const EPISODES_SHOWN = 12;

/** Whole days from today (local) until the given YYYY-MM-DD date. */
function daysUntil(iso: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${iso}T00:00:00`).getTime() - today.getTime()) / 86_400_000);
}

function countdown(iso: string) {
  const n = daysUntil(iso);
  if (n > 1) return `${n} days left`;
  if (n === 1) return "Releases tomorrow";
  if (n === 0) return "Releases today";
  return "Released";
}

const formatMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`);

/**
 * "Details" tab: release date, platform, language, country, total episodes and
 * more. Shows what is saved on the post right away and fills the rest in from TMDB.
 */
export function DetailsTab({ movie, tmdbMeta, seasonCount }: Props) {
  const liveRating = useLiveRating(movie);
  const isMovie = movie?.type === "Movie";
  const [showAll, setShowAll] = useState(false);

  // "S01" / "Season 2" saved on the post -> season number
  const seasonHintRaw = String(movie?.season ?? "").match(/\d+/);
  const seasonHint = seasonHintRaw ? Number(seasonHintRaw[0]) : null;

  const { data: tmdbRaw, isLoading } = useQuery({
    queryKey: ["movie-tmdb-details-v2", movie?.id, movie?.title, movie?.year, seasonHint],
    enabled: Boolean(movie?.title),
    queryFn: async () => {
      try {
        if (movie.tmdb_id && movie.tmdb_type) {
          return await fetchTmdbDetails(movie.tmdb_type, movie.tmdb_id, undefined, seasonHint);
        }
        const match = await matchTmdb(movie.title, movie.year ?? null, movie.type);
        return match ? await fetchTmdbDetails(match.mediaType, match.id, undefined, seasonHint) : null;
      } catch {
        return null;
      }
    },
    staleTime: 3_600_000,
    refetchOnWindowFocus: false,
  });

  // Always-safe copy: a missing list becomes an empty one, so the page can never crash.
  const tmdb = tmdbRaw
    ? {
        ...tmdbRaw,
        episodes: tmdbRaw.episodes ?? [],
        networks: tmdbRaw.networks ?? [],
        providers: tmdbRaw.providers ?? [],
        nextEpisode: tmdbRaw.nextEpisode ?? null,
        seasonNumber: tmdbRaw.seasonNumber ?? null,
      }
    : null;

  const releaseDate: string = tmdb?.releaseDate || movie?.release_date || "";
  const releaseText = releaseDate
    ? formatDate(releaseDate.slice(0, 10))
    : movie?.year
      ? String(movie.year)
      : "";

  const languages: string[] = Array.isArray(movie?.languages) ? movie.languages : [];
  const languageText = languages.length ? languages.join(", ") : tmdb?.language || "";
  const countries = tmdbMeta?.countries ?? [];
  const genres = tmdbMeta?.genres?.length ? tmdbMeta.genres : movie?.genre ? [movie.genre] : [];
  const runtime: number | null = movie?.duration_minutes || tmdb?.runtime || null;
  const status = tmdb?.status ? STATUS_LABEL[tmdb.status] ?? tmdb.status : "";

  const uploadedEpisodes = isMovie
    ? 0
    : ((movie?.seasons || []) as any[]).reduce((n, s) => n + (Array.isArray(s?.episodes) ? s.episodes.length : 0), 0);
  const totalSeasons = tmdb?.totalSeasons || seasonCount || 0;

  const facts: { icon: typeof Film; label: string; value: string }[] = [];
  const add = (icon: typeof Film, label: string, value: string) => {
    if (value) facts.push({ icon, label, value });
  };
  add(CalendarDays, "Release Date", releaseText);
  add(Film, "Status", status);
  add(Volume2, "Language", languageText);
  add(Globe, "Country", countries.join(", "));
  add(Layers, "Quality", movie?.quality || "");
  add(Clock, isMovie ? "Runtime" : "Episode Length", runtime ? formatMinutes(runtime) : "");
  if (!isMovie) {
    add(Layers, "Seasons", totalSeasons ? String(totalSeasons) : "");
    add(Layers, "Total Episodes", tmdb?.totalEpisodes ? String(tmdb.totalEpisodes) : "");
    add(Layers, "Uploaded Episodes", uploadedEpisodes ? String(uploadedEpisodes) : "");
  }
  add(Star, "Rating", typeof liveRating === "number" ? liveRating.toFixed(1) : "");


  const hasPlatform = Boolean(tmdb && (tmdb.networks.length || tmdb.providers.length));

  return (
    <div className="mt-4 space-y-6 pb-4">
      {tmdb?.originalTitle && tmdb.originalTitle !== movie.title && (
        <p className="text-xs text-white/50 break-words">{tmdb.originalTitle}</p>
      )}
      {tmdb?.tagline && <p className="text-xs italic text-white/60">{tmdb.tagline}</p>}

      <section className="space-y-3">
        <SectionTitle>Details</SectionTitle>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {facts.map((f) => (
            <Fact key={f.label} icon={f.icon} label={f.label} value={f.value} />
          ))}
        </div>

        {tmdb?.nextEpisode && (
          <p className="text-xs sm:text-sm text-white/60">
            Next episode: S{tmdb.nextEpisode.season} · EP {tmdb.nextEpisode.number}{" "}
            {tmdb.nextEpisode.date ? (
              <>
                on <span className="font-semibold text-white">{formatDate(tmdb.nextEpisode.date)}</span>
              </>
            ) : (
              <span className="font-semibold text-white">— date not announced yet</span>
            )}
          </p>
        )}

        {genres.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {genres.map((g) => (
              <span key={g} className="rounded-full border border-white/15 px-3 py-1 text-xs text-white/70">
                {g}
              </span>
            ))}
          </div>
        )}
      </section>

      {!isMovie && (tmdb?.episodes.length ?? 0) > 0 && (
        <section className="space-y-3">
          <SectionTitle>
            Episode Schedule{tmdb?.seasonNumber ? ` — Season ${tmdb.seasonNumber}` : ""}
          </SectionTitle>
          <div className="rounded-xl border border-white/10 overflow-hidden divide-y divide-white/5">
            {(showAll ? tmdb!.episodes : tmdb!.episodes.slice(0, EPISODES_SHOWN)).map((e) => (
              <div key={e.number} className="flex items-center gap-3 bg-white/[0.03] px-3 py-2.5">
                <span className="w-12 shrink-0 text-xs font-extrabold text-pink-400">EP {e.number}</span>
                <span className="min-w-0 flex-1 truncate text-sm">{e.name}</span>
                <span className="shrink-0 text-right leading-tight">
                  <span className="block text-xs font-semibold">{e.date ? formatDate(e.date) : "TBA"}</span>
                  {e.date && (
                    <span className={cn("block text-[11px]", daysUntil(e.date) < 0 ? "text-white/35" : "text-green-400")}>
                      {countdown(e.date)}
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
          {tmdb!.episodes.length > EPISODES_SHOWN && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-semibold hover:bg-white/10"
            >
              {showAll ? "Show less" : `Show all ${tmdb!.episodes.length} episodes`}
            </button>
          )}
        </section>
      )}

      <section className="space-y-3">
        <SectionTitle>Platform</SectionTitle>
        {isLoading ? (
          <div className="h-8 w-40 rounded-full bg-white/5" />
        ) : !hasPlatform ? (
          <p className="text-sm text-white/50">Platform not announced yet.</p>
        ) : (
          <div className="space-y-3">
            {tmdb!.networks.length > 0 && <PlatformGroup label="Network / Channel" items={tmdb!.networks} />}
            {tmdb!.providers.length > 0 && <PlatformGroup label="Streaming on" items={tmdb!.providers} />}
          </div>
        )}
      </section>
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-[15px] font-bold text-white">
      <span className="w-1 h-4 rounded-full bg-red-500" />
      {children}
    </h2>
  );
}

function Fact({ icon: Icon, label, value }: { icon: typeof Film; label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
      <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-white/45">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <div className="mt-1 text-sm font-semibold break-words">{value}</div>
    </div>
  );
}

function PlatformGroup({ label, items }: { label: string; items: { name: string; logo: string }[] }) {
  return (
    <div className="space-y-2">
      <p className="text-xs text-white/45">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((p) => (
          <span
            key={p.name}
            className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-3 text-sm font-semibold"
          >
            {p.logo ? (
              <img src={p.logo} alt="" className="h-6 w-6 rounded-full object-contain bg-white/90" />
            ) : (
              <Tv className="h-5 w-5 m-0.5 text-white/60" />
            )}
            {p.name}
          </span>
        ))}
      </div>
    </div>
  );
}
