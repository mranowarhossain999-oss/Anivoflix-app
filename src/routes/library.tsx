import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Header } from "@/components/Header";
import { MovieCard } from "@/components/MovieCard";
import { fetchMovies, fetchAdultMovies, type ContentType } from "@/lib/movies";
import { cn } from "@/lib/utils";
import { getCachedMeta, resolveMeta } from "@/lib/tmdbMeta";

export const Route = createFileRoute("/library")({
  head: () => ({
    meta: [
      { title: "Library — AnivoFlix" },
      { name: "description", content: "Browse every category and language on AnivoFlix in one place." },
      { property: "og:title", content: "Library — AnivoFlix" },
      { property: "og:description", content: "Browse every category and language on AnivoFlix in one place." },
    ],
    links: [{ rel: "canonical", href: "https://anivoflix.com/library" }],
  }),
  component: LibraryPage,
});

// Serial order matches the site's main navigation (Header / BottomNav).
const CATEGORIES: { label: string; type: ContentType | null }[] = [
  { label: "All", type: null },
  { label: "Movie", type: "Movie" },
  { label: "Series", type: "Series" },
  { label: "Anime", type: "Anime" },
  { label: "Serial", type: "Serial" },
  { label: "TV Show", type: "TV Show" },
  { label: "Mini Drama", type: "Mini Drama" },
  { label: "Web Series", type: "Web Series" },
  { label: "18+", type: "18+" },
];

const LANGUAGES = ["All", "Hindi", "Bengali", "English", "Korean", "Chinese", "Filipino"];

function LibraryPage() {
  const [category, setCategory] = useState<ContentType | null>(null);
  const [language, setLanguage] = useState<string>("All");
  const [country, setCountry] = useState<string>("All");
  const [genre, setGenre] = useState<string>("All");
  const [visibleCount, setVisibleCount] = useState(24);
  // post id -> { genres, countries } (filled from TMDB, a few posts at a time)
  const [metaMap, setMetaMap] = useState<Record<string, { genres: string[]; countries: string[] }>>({});
  const [metaProgress, setMetaProgress] = useState({ done: 0, total: 0 });

  const { data: posts = [], isLoading } = useQuery({
    queryKey: ["library", category, language],
    queryFn: async () => {
      // Fetch each relevant type on its own request so one type can never
      // crowd the others out of a shared result window, then merge.
      const types: ContentType[] = category
        ? [category]
        : ["Movie", "Series", "Anime", "Serial", "TV Show", "Mini Drama", "Web Series"];
      const lists = await Promise.all(
        types.map((type) => fetchMovies({ type, onlyPublished: true, limitCount: 300 })),
      );
      // 18+ tab also includes any post with "18+" in its title.
      if (category === "18+") lists.splice(0, lists.length, await fetchAdultMovies());
      let combined = lists.flat();

      if (language !== "All") {
        combined = combined.filter((m: any) =>
          Array.isArray(m.languages) &&
          m.languages.some((l: string) => l.toLowerCase() === language.toLowerCase()),
        );
      }

      const time = (m: any) => new Date(m.updated_at || m.created_at).getTime();
      return combined.sort((a: any, b: any) => time(b) - time(a));
    },
  });

  // Load country + genre info for every post in the background.
  useEffect(() => {
    if (!posts.length) return;
    let cancelled = false;

    const initial: Record<string, { genres: string[]; countries: string[] }> = {};
    const missing: any[] = [];
    for (const p of posts as any[]) {
      const cached = getCachedMeta(p);
      if (cached) initial[p.id] = cached;
      else missing.push(p);
    }
    setMetaMap((prev) => ({ ...prev, ...initial }));
    setMetaProgress({ done: 0, total: missing.length });
    if (!missing.length) return;

    let index = 0;
    let done = 0;
    let buffer: Record<string, { genres: string[]; countries: string[] }> = {};
    const flush = () => {
      if (cancelled || !Object.keys(buffer).length) return;
      const batch = buffer;
      buffer = {};
      setMetaMap((prev) => ({ ...prev, ...batch }));
    };
    const timer = setInterval(() => {
      flush();
      if (!cancelled) setMetaProgress({ done, total: missing.length });
    }, 700);

    const worker = async () => {
      while (!cancelled) {
        const p = missing[index++];
        if (!p) return;
        const meta = await resolveMeta(p);
        if (meta) buffer[p.id] = meta;
        done++;
      }
    };
    Promise.all([worker(), worker(), worker(), worker()]).then(() => {
      clearInterval(timer);
      flush();
      if (!cancelled) setMetaProgress({ done: missing.length, total: missing.length });
    });

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [posts]);

  const countryOptions = useMemo(() => {
    const count = new Map<string, number>();
    Object.values(metaMap).forEach((m) => m.countries.forEach((c) => count.set(c, (count.get(c) || 0) + 1)));
    return ["All", ...[...count.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c)];
  }, [metaMap]);

  const genreOptions = useMemo(() => {
    const count = new Map<string, number>();
    Object.values(metaMap).forEach((m) => m.genres.forEach((g) => count.set(g, (count.get(g) || 0) + 1)));
    return ["All", ...[...count.entries()].sort((a, b) => b[1] - a[1]).map(([g]) => g)];
  }, [metaMap]);

  const filteredPosts = useMemo(() => {
    if (country === "All" && genre === "All") return posts as any[];
    return (posts as any[]).filter((p) => {
      const m = metaMap[p.id];
      if (!m) return false;
      if (country !== "All" && !m.countries.includes(country)) return false;
      if (genre !== "All" && !m.genres.includes(genre)) return false;
      return true;
    });
  }, [posts, metaMap, country, genre]);

  const handleCountry = (c: string) => {
    setCountry(c);
    setVisibleCount(24);
  };

  const handleGenre = (g: string) => {
    setGenre(g);
    setVisibleCount(24);
  };

  const handleCategory = (type: ContentType | null) => {
    setCategory(type);
    setVisibleCount(24);
  };

  const handleLanguage = (lang: string) => {
    setLanguage(lang);
    setVisibleCount(24);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-6 pb-4">
        <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-[#FFE7BE] to-[#9333EA]">Library</span>
        </h1>
        <p className="text-white/50 text-xs sm:text-sm mt-1">Every category and language, in one place.</p>
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6">
        <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => handleCategory(c.type)}
              className={cn(
                "shrink-0 px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap",
                category === c.type
                  ? "bg-gradient-to-r from-purple-600 to-pink-500 text-white"
                  : "bg-white/[0.06] text-white/70 hover:bg-white/10 hover:text-white",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex gap-2 overflow-x-auto pb-2 mt-2 -mx-1 px-1">
          {LANGUAGES.map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => handleLanguage(lang)}
              className={cn(
                "shrink-0 px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap border",
                language === lang
                  ? "bg-pink-400/15 border-pink-300/50 text-pink-200"
                  : "bg-white/[0.04] border-white/10 text-white/70 hover:bg-white/10 hover:text-white",
              )}
            >
              {lang}
            </button>
          ))}
        </div>

        {countryOptions.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-2 mt-2 -mx-1 px-1">
            <span className="shrink-0 self-center text-[10px] font-black uppercase tracking-wider text-white/40 pr-1">Country</span>
            {countryOptions.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => handleCountry(c)}
                className={cn(
                  "shrink-0 px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap border",
                  country === c
                    ? "bg-cyan-400/15 border-cyan-300/50 text-cyan-200"
                    : "bg-white/[0.04] border-white/10 text-white/70 hover:bg-white/10 hover:text-white",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        {genreOptions.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-2 mt-2 -mx-1 px-1">
            <span className="shrink-0 self-center text-[10px] font-black uppercase tracking-wider text-white/40 pr-1">Genre</span>
            {genreOptions.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => handleGenre(g)}
                className={cn(
                  "shrink-0 px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap border",
                  genre === g
                    ? "bg-amber-400/15 border-amber-300/50 text-amber-200"
                    : "bg-white/[0.04] border-white/10 text-white/70 hover:bg-white/10 hover:text-white",
                )}
              >
                {g}
              </button>
            ))}
          </div>
        )}

        {metaProgress.total > 0 && metaProgress.done < metaProgress.total && (
          <p className="text-[11px] text-white/40 mt-1">
            Country ও Genre লোড হচ্ছে… {metaProgress.done}/{metaProgress.total}
          </p>
        )}
      </div>

      <div className="max-w-7xl mx-auto px-3 sm:px-6 pb-10 mt-5">
        {isLoading ? (
          <div className="-mx-[7px] sm:mx-0 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-[5px] sm:gap-3">
            {Array.from({ length: 14 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] rounded-[4px] bg-white/5" />
            ))}
          </div>
        ) : filteredPosts.length === 0 ? (
          <div className="text-center py-20 text-white/40">
            {posts.length > 0 && (country !== "All" || genre !== "All") && metaProgress.done < metaProgress.total
              ? "লোড হচ্ছে… একটু অপেক্ষা করুন।"
              : "No posts found."}
          </div>
        ) : (
          <>
          <div className="-mx-[7px] sm:mx-0 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-[5px] sm:gap-3">
            {filteredPosts.slice(0, visibleCount).map((p: any) => (
              <MovieCard key={p.id} movie={p} preferredLanguage={language !== "All" ? language : undefined} />
            ))}
          </div>
          {visibleCount < filteredPosts.length && (
            <div className="flex justify-center mt-8">
              <button
                type="button"
                onClick={() => setVisibleCount((count) => count + 24)}
                className="px-7 py-3 rounded-xl bg-white/10 border border-white/15 text-white font-semibold hover:bg-white/15 transition"
              >
                Show More
              </button>
            </div>
          )}
          </>
        )}
      </div>
    </div>
  );
}
