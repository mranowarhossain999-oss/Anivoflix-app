import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, CalendarDays, Clock, Globe, Layers, Play, Star, Tv } from "lucide-react";
import { Header } from "@/components/Header";
import { fetchUpcomingDetail, fetchUpcomingSettings, formatDate } from "@/lib/upcoming";
import { cn } from "@/lib/utils";

/** Whole days from today (local) until the given YYYY-MM-DD date. */
function daysUntil(iso: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((new Date(`${iso}T00:00:00`).getTime() - today.getTime()) / 86_400_000);
}

function countdown(iso: string) {
  if (!iso) return "Release date TBA";
  const n = daysUntil(iso);
  if (n > 1) return `${n} days left`;
  if (n === 1) return "Releases tomorrow";
  if (n === 0) return "Releases today";
  return "Released";
}

const EPISODES_SHOWN = 12;

export function UpcomingDetailPage({ type, id }: { type: "movie" | "tv"; id: string }) {
  const [showAll, setShowAll] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["upcoming-detail", type, id],
    queryFn: () => fetchUpcomingDetail(type, id),
    staleTime: 30 * 60 * 1000,
  });
  const { data: settings } = useQuery({
    queryKey: ["home", "upcoming-settings"],
    queryFn: fetchUpcomingSettings,
  });

  const dubs = settings?.dubs[`${type}-${id}`] ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      {isLoading && (
        <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-6 space-y-4">
          <div className="h-48 rounded-xl bg-white/5" />
          <div className="h-6 w-2/3 rounded bg-white/5" />
          <div className="h-24 rounded bg-white/5" />
        </div>
      )}

      {isError && (
        <div className="max-w-5xl mx-auto px-4 py-20 text-center space-y-4">
          <p className="text-white/60">Details could not be loaded. Please try again.</p>
          <Link to="/" className="inline-block rounded-full bg-white/10 px-5 py-2 text-sm font-semibold">Back to Home</Link>
        </div>
      )}

      {data && (
        <>
          {/* Hero */}
          <div className="relative overflow-hidden">
            {data.backdrop && (
              <img src={data.backdrop} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-background/30" />

            <div className="relative max-w-5xl mx-auto px-3 sm:px-6 pt-4 pb-6">
              <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-white/70 hover:text-white mb-4">
                <ArrowLeft className="h-4 w-4" /> Back
              </Link>

              <div className="flex gap-4 sm:gap-6">
                {data.poster && (
                  <img
                    src={data.poster}
                    alt={data.title}
                    className="w-[34%] max-w-[210px] sm:w-52 shrink-0 self-start rounded-lg border border-white/10 object-cover aspect-[2/3]"
                  />
                )}
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#8b0000] px-2.5 py-1 text-[11px] font-extrabold text-white">{data.kind}</span>
                    {data.status && <span className="rounded bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white/80">{data.status}</span>}
                    {data.rating !== null && (
                      <span className="inline-flex items-center gap-1 rounded bg-white/10 px-2.5 py-1 text-[11px] font-bold">
                        <Star className="h-3 w-3 fill-pink-400 text-pink-400" /> {data.rating}
                      </span>
                    )}
                  </div>

                  <h1 className="text-xl sm:text-4xl font-black leading-tight">{data.title}</h1>
                  {data.originalTitle && data.originalTitle !== data.title && (
                    <p className="text-xs sm:text-sm text-white/50 truncate">{data.originalTitle}</p>
                  )}
                  {data.tagline && <p className="text-xs sm:text-sm italic text-white/60">{data.tagline}</p>}

                  <div className="inline-flex items-center gap-2 rounded-xl bg-green-600/20 border border-green-500/40 px-3 py-2">
                    <CalendarDays className="h-4 w-4 text-green-400" />
                    <div className="leading-tight">
                      <div className="text-sm font-bold">{data.releaseDate ? formatDate(data.releaseDate) : "TBA"}</div>
                      <div className="text-[11px] text-green-300">{countdown(data.releaseDate)}</div>
                    </div>
                  </div>

                  {dubs.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {dubs.map((d) => (
                        <span key={d} className="rounded-full bg-pink-600 px-2.5 py-0.5 text-[11px] font-extrabold">{d} Dubbed</span>
                      ))}
                    </div>
                  )}

                  {data.trailerUrl && (
                    <a
                      href={data.trailerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 px-5 py-2 text-sm font-bold text-white hover:opacity-90"
                    >
                      <Play className="h-4 w-4 fill-white" /> Watch Trailer
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="max-w-5xl mx-auto px-3 sm:px-6 pb-12 space-y-8">
            {/* Overview */}
            {data.overview && (
              <section className="space-y-2">
                <SectionTitle>Overview</SectionTitle>
                <p className="text-sm sm:text-base leading-relaxed text-white/75">{data.overview}</p>
              </section>
            )}

            {/* Quick facts */}
            <section className="space-y-3">
              <SectionTitle>Details</SectionTitle>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <Fact icon={CalendarDays} label="Release Date" value={data.releaseDate ? formatDate(data.releaseDate) : "TBA"} />
                <Fact icon={Globe} label="Language" value={data.language || "—"} />
                <Fact icon={Globe} label="Country" value={data.countries.join(", ") || "—"} />
                {data.tmdbType === "tv" && <Fact icon={Layers} label="Total Episodes" value={data.totalEpisodes ? String(data.totalEpisodes) : "TBA"} />}
                {data.tmdbType === "tv" && <Fact icon={Layers} label="Seasons" value={data.totalSeasons ? String(data.totalSeasons) : "TBA"} />}
                <Fact icon={Clock} label={data.tmdbType === "tv" ? "Episode Length" : "Runtime"} value={data.runtime ? `${data.runtime} min` : "TBA"} />
              </div>
              {data.genres.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {data.genres.map((g) => (
                    <span key={g} className="rounded-full border border-white/15 px-3 py-1 text-xs text-white/70">{g}</span>
                  ))}
                </div>
              )}
            </section>

            {/* Platform */}
            <section className="space-y-3">
              <SectionTitle>Platform</SectionTitle>
              {data.networks.length === 0 && data.providers.length === 0 ? (
                <p className="text-sm text-white/50">Platform not announced yet.</p>
              ) : (
                <div className="space-y-3">
                  {data.networks.length > 0 && (
                    <PlatformGroup label="Network / Channel" items={data.networks} />
                  )}
                  {data.providers.length > 0 && (
                    <PlatformGroup label="Streaming on" items={data.providers} />
                  )}
                </div>
              )}
            </section>

            {/* Episode schedule */}
            {data.tmdbType === "tv" && (
              <section className="space-y-3">
                <SectionTitle>
                  Episode Schedule{data.seasonNumber ? ` — Season ${data.seasonNumber}` : ""}
                </SectionTitle>

                {data.nextEpisode?.date && (
                  <p className="text-xs sm:text-sm text-white/60">
                    Next episode: S{data.nextEpisode.season} · EP {data.nextEpisode.number} on{" "}
                    <span className="font-semibold text-white">{formatDate(data.nextEpisode.date)}</span>
                  </p>
                )}

                {data.episodes.length === 0 ? (
                  <p className="text-sm text-white/50">Episode dates have not been announced yet.</p>
                ) : (
                  <>
                    <div className="rounded-xl border border-white/10 overflow-hidden divide-y divide-white/5">
                      {(showAll ? data.episodes : data.episodes.slice(0, EPISODES_SHOWN)).map((e) => (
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
                    {data.episodes.length > EPISODES_SHOWN && (
                      <button
                        type="button"
                        onClick={() => setShowAll((v) => !v)}
                        className="w-full rounded-xl border border-white/10 bg-white/5 py-2.5 text-sm font-semibold hover:bg-white/10"
                      >
                        {showAll ? "Show less" : `Show all ${data.episodes.length} episodes`}
                      </button>
                    )}
                  </>
                )}
              </section>
            )}

            {/* Cast */}
            {data.cast.length > 0 && (
              <section className="space-y-3">
                <SectionTitle>Cast</SectionTitle>
                <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                  {data.cast.map((c) => (
                    <div key={`${c.name}-${c.character}`} className="w-20 shrink-0 text-center">
                      {c.photo ? (
                        <img src={c.photo} alt={c.name} loading="lazy" className="h-20 w-20 rounded-full object-cover border border-white/10" />
                      ) : (
                        <div className="h-20 w-20 rounded-full bg-white/5" />
                      )}
                      <p className="mt-1.5 truncate text-xs font-semibold">{c.name}</p>
                      {c.character && <p className="truncate text-[11px] text-white/45">{c.character}</p>}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-2 text-lg sm:text-xl font-bold">
      <span className="w-1 h-5 rounded-full bg-gradient-to-b from-purple-500 to-pink-400" />
      {children}
    </h2>
  );
}

function Fact({ icon: Icon, label, value }: { icon: typeof Tv; label: string; value: string }) {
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
          <span key={p.name} className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-3 text-sm font-semibold">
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
