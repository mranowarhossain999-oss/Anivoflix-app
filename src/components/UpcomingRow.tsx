import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { fetchUpcoming, fetchUpcomingSettings } from "@/lib/upcoming";
import { fetchCatalog } from "@/lib/movies";
import { cn } from "@/lib/utils";

/** Home page row of upcoming movies, series and anime. Titles that are already uploaded are left out. */
export function UpcomingRow() {
  const { data: items = [] } = useQuery({
    queryKey: ["home", "upcoming"],
    queryFn: fetchUpcoming,
    staleTime: 60 * 60 * 1000,
  });
  const { data: settings } = useQuery({
    queryKey: ["home", "upcoming-settings"],
    queryFn: fetchUpcomingSettings,
  });

  // Posts already uploaded here (matched by TMDB id) no longer count as upcoming.
  const { data: catalog = [] } = useQuery({
    queryKey: ["home", "upcoming-catalog"],
    queryFn: fetchCatalog,
    staleTime: 60 * 1000,
  });
  const uploaded = new Set<string>();
  for (const m of catalog) {
    if (typeof m.tmdb_id !== "number") continue;
    const tmdbType = m.tmdb_type ?? (m.type === "Movie" ? "movie" : "tv");
    uploaded.add(`${tmdbType}-${m.tmdb_id}`);
  }

  const visible = items.filter((i) => !settings?.hidden.includes(i.key) && !uploaded.has(i.key));
  if (visible.length === 0) return null;

  return (
    <section className="space-y-3">
      <h2 className="flex items-center gap-2 px-1.5 sm:px-6 text-lg sm:text-2xl font-bold tracking-tight text-white">
        <span className="w-1 h-5 rounded-full bg-gradient-to-b from-purple-500 to-pink-400" />
        Upcoming
      </h2>
      <div className="flex gap-[5px] sm:gap-3 overflow-x-auto no-scrollbar px-[5px] sm:px-6 pb-2">
        {visible.map((item) => {
          const dubs = settings?.dubs[item.key] ?? [];
          const date = new Date(`${item.date}T00:00:00`);
          const [tmdbType, tmdbId] = item.key.split("-");
          return (
            <Link
              key={item.key}
              to="/upcoming/$type/$id"
              params={{ type: tmdbType, id: tmdbId }}
              className="block w-[31%] sm:w-40 shrink-0"
            >
              <div className="relative aspect-[2/3] overflow-hidden rounded-t-[4px] bg-white/[0.04]">
                <img src={item.poster} alt={item.title} loading="lazy" className="h-full w-full object-cover" />
                <div className="absolute left-0 top-0 min-w-9 rounded-br-[6px] bg-green-600 px-1.5 pb-1.5 pt-1 text-center font-extrabold leading-tight text-white">
                  <div className="text-[11px]">{date.toLocaleDateString("en-US", { month: "short" })}</div>
                  <div className="text-sm">{date.getDate()}</div>
                </div>
                <span className="absolute right-0 top-0 rounded-bl-[4px] bg-[#8b0000] px-2.5 py-1 text-[11px] font-extrabold text-white">
                  {item.kind}
                </span>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-1 pb-2 pt-5 text-center">
                  <span
                    className={cn(
                      "inline-block rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white",
                      dubs.length ? "bg-pink-600" : "bg-black/80",
                    )}
                  >
                    {dubs.length ? `${dubs.join(" • ")} Dubbed` : item.language}
                  </span>
                </div>
              </div>
              <p className="truncate rounded-b-[4px] bg-[#1b1c22] px-1.5 py-1.5 text-xs sm:text-sm font-semibold text-white">{item.title}</p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
