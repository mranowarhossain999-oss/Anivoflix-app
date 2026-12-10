import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowUpLeft, Flame, Search as SearchIcon, TrendingUp, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Header } from "@/components/Header";
import { MovieCard } from "@/components/MovieCard";
import { fetchSearchMovies, fetchMovies } from "@/lib/movies";
import type { Movie } from "@/lib/movies";
import { fetchTopSearches, recordSearch } from "@/lib/searchStats";

export const Route = createFileRoute("/search")({
  validateSearch: z.object({ q: z.string().optional().default("") }),
  head: () => ({
    meta: [
      { title: "Search — Anivoflix.Com" },
      { name: "description", content: "Search the Anivoflix.Com catalog to find movies and series by title across every genre." },
      { property: "og:title", content: "Search — Anivoflix.Com" },
      { property: "og:description", content: "Search the Anivoflix.Com catalog to find movies and series by title across every genre." },
      { property: "og:url", content: "https://anivoflix.com/search" },
    ],
    links: [{ rel: "canonical", href: "https://anivoflix.com/search" }],
  }),
  component: SearchPage,
});

const MAX_SUGGESTIONS = 8;
const MAX_TRENDING_CHIPS = 10;
const MAX_TRENDING_POSTS = 12;

function SectionTitle({ icon, children }: { icon?: React.ReactNode; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-lg sm:text-2xl font-extrabold tracking-tight text-white">
      <span className="w-1 h-5 rounded-full bg-gradient-to-b from-purple-500 to-pink-400" />
      {children}
      {icon}
    </h2>
  );
}

const RANK_STYLES = [
  "bg-gradient-to-br from-amber-300 to-orange-500 text-black",
  "bg-gradient-to-br from-slate-200 to-slate-400 text-black",
  "bg-gradient-to-br from-orange-300 to-amber-700 text-black",
];

/**
 * Shown when the search box is empty:
 * 1) Trending searches = the terms people search most on this site
 * 2) Trending now (poster row of trending posts)
 */
function TrendingBlock({ onPick }: { onPick: (title: string) => void }) {
  // Same query key as the home page, so it is usually already cached.
  const { data: trending = [], isLoading } = useQuery({
    queryKey: ["home", "trending"],
    queryFn: () => fetchMovies({ onlyPublished: true, trendingOnly: true, limitCount: 12 }),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  // Most-searched terms recorded from real searches on the site.
  const { data: topSearches = [], isLoading: loadingSearches } = useQuery({
    queryKey: ["search", "top"],
    queryFn: () => fetchTopSearches(MAX_TRENDING_CHIPS),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const posts = (trending as Movie[]).slice(0, MAX_TRENDING_POSTS);

  // Real top searches first; trending titles only fill the gaps until enough searches exist.
  const chips = (() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const add = (t: string) => {
      const title = t.trim();
      const key = title.toLowerCase();
      if (!title || seen.has(key) || out.length >= MAX_TRENDING_CHIPS) return;
      seen.add(key);
      out.push(title);
    };
    topSearches.forEach((s) => add(s.term));
    if (out.length < 6) (trending as Movie[]).forEach((m) => add(m.title ?? ""));
    return out;
  })();

  const chipsLoading = loadingSearches || (isLoading && chips.length === 0);

  if (!isLoading && !loadingSearches && posts.length === 0 && chips.length === 0) {
    return <p className="text-muted-foreground text-center py-16 px-4">Type a title to search the catalog.</p>;
  }

  return (
    <div className="max-w-7xl mx-auto py-6 space-y-9">
      <section className="space-y-4 px-4 sm:px-6">
        <SectionTitle icon={<Flame className="h-5 w-5 text-orange-400" />}>Trending Searches</SectionTitle>
        <div className="flex flex-wrap gap-2.5">
          {chipsLoading
            ? Array.from({ length: 6 }).map((_, i) => (
                <span key={i} className="h-10 w-28 rounded-full bg-white/[0.06] animate-pulse" />
              ))
            : chips.map((title, i) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => onPick(title)}
                  className="group flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] py-1.5 pl-1.5 pr-4 text-[13px] sm:text-sm font-semibold text-white/90 backdrop-blur transition hover:border-pink-400/60 hover:bg-pink-500/15 hover:text-white active:scale-95"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                      RANK_STYLES[i] ?? "bg-white/10 text-white/70"
                    }`}
                  >
                    {i + 1}
                  </span>
                  {title}
                </button>
              ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="px-4 sm:px-6">
          <SectionTitle icon={<TrendingUp className="h-5 w-5 text-pink-400" />}>Trending Now</SectionTitle>
        </div>
        <div className="flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar px-4 sm:px-6 pb-2 snap-x">
          {isLoading
            ? Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="w-[31%] sm:w-[170px] shrink-0">
                  <div className="aspect-[2/3] rounded-xl bg-white/[0.05] animate-pulse" />
                </div>
              ))
            : posts.map((m, i) => {
                const img = m.poster_url ?? m.backdrop_url ?? "";
                return (
                  <a
                    key={m.id}
                    href={`/movie/${encodeURIComponent(m.id)}`}
                    className="group w-[31%] sm:w-[170px] shrink-0 snap-start"
                  >
                    <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-white/[0.05] border border-white/10 shadow-lg shadow-black/40 transition group-hover:border-pink-400/60">
                      {img && (
                        <img
                          src={img}
                          alt={m.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      )}
                      <span className="absolute left-0 top-0 rounded-br-xl bg-gradient-to-br from-purple-600 to-pink-500 px-2 py-0.5 text-[11px] font-black text-white">
                        {i + 1}
                      </span>
                      <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-black/60 to-transparent" />
                    </div>
                    <p className="mt-2 text-center text-[12px] sm:text-sm font-semibold leading-snug text-white line-clamp-2">
                      {m.title}
                    </p>
                  </a>
                );
              })}
        </div>
      </section>
    </div>
  );
}

function SearchPage() {
  const { q } = Route.useSearch();
  const navigate = useNavigate();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [text, setText] = useState(q);
  // `term` is the search that has actually been run (shows poster results).
  const [term, setTerm] = useState(q.trim());
  // While typing, only the name suggestions are shown. After a suggestion is
  // tapped (or Enter is pressed) the search runs and results are shown.
  const [typing, setTyping] = useState(false);
  const [liveTerm, setLiveTerm] = useState("");

  // Sync state when the URL's q changes (e.g. searching from the desktop header)
  useEffect(() => {
    setText(q);
    setTerm(q.trim());
    setTyping(false);
  }, [q]);

  // Debounce what is typed so suggestions update live without hammering the DB.
  useEffect(() => {
    const t = window.setTimeout(() => setLiveTerm(text.trim()), 200);
    return () => window.clearTimeout(t);
  }, [text]);

  const { data: suggestionMovies = [], isFetching: suggesting } = useQuery({
    queryKey: ["movies", "search", liveTerm],
    queryFn: () => fetchSearchMovies(liveTerm),
    enabled: typing && !!liveTerm,
  });

  const { data: movies = [], isFetching } = useQuery({
    queryKey: ["movies", "search", term],
    queryFn: () => fetchSearchMovies(term),
    enabled: !!term && !typing,
  });

  // Count the search once results exist, so "Trending Searches" reflects what people really look for.
  useEffect(() => {
    if (!term || typing || isFetching || (movies as any[]).length === 0) return;
    const low = term.toLowerCase();
    const list = movies as any[];
    const exact = list.find((m) => (m.title ?? "").trim().toLowerCase() === low);
    const partial = list.find((m) => (m.title ?? "").toLowerCase().includes(low));
    recordSearch((exact ?? partial)?.title ?? term);
  }, [term, typing, isFetching, movies]);

  // Unique titles, best (starts-with) matches first, capped.
  const suggestions = (() => {
    const low = liveTerm.toLowerCase();
    const seen = new Set<string>();
    const titles: string[] = [];
    for (const m of suggestionMovies as any[]) {
      const key = m.title.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      titles.push(m.title.trim());
    }
    titles.sort((a, b) => Number(b.toLowerCase().startsWith(low)) - Number(a.toLowerCase().startsWith(low)));
    return titles.slice(0, MAX_SUGGESTIONS);
  })();

  const runSearch = (value: string) => {
    const next = value.trim();
    setText(value);
    setTerm(next);
    setTyping(false);
    inputRef.current?.blur();
    navigate({ to: "/search", search: { q: next }, replace: true });
  };

  const goBack = () => {
    if (window.history.length > 1) router.history.back();
    else navigate({ to: "/" });
  };

  return (
    <div className="min-h-screen pb-28">
      {/* Desktop keeps the normal site header */}
      <div className="hidden md:block">
        <Header />
      </div>

      {/* Full-width search bar (replaces the logo on mobile) */}
      <div className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-white/10 md:static md:border-0 md:bg-transparent">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex items-center gap-2">
          <button
            type="button"
            onClick={goBack}
            aria-label="Back"
            className="md:hidden p-2 -ml-1 rounded-full text-white/80 hover:text-white hover:bg-white/10 shrink-0"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim()) runSearch(text);
            }}
            className="flex-1 flex items-center gap-2.5 bg-white/[0.07] border border-white/10 rounded-full h-12 px-4 shadow-inner transition focus-within:border-pink-400 focus-within:bg-white/[0.1] focus-within:shadow-[0_0_0_4px_rgba(236,72,153,0.15),0_8px_30px_-8px_rgba(168,85,247,0.5)]"
          >
            <SearchIcon className="h-[18px] w-[18px] text-pink-300/80 shrink-0" />
            <input
              ref={inputRef}
              autoFocus
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setTyping(true);
              }}
              onFocus={() => {
                if (text.trim() && text.trim() !== term) setTyping(true);
              }}
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              placeholder="Search movies, series, anime…"
              aria-label="Search posts"
              className="flex-1 min-w-0 bg-transparent outline-none text-[15px] text-white placeholder:text-white/40 [&::-webkit-search-cancel-button]:hidden"
            />
            {text && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setText("");
                  setTyping(true);
                  inputRef.current?.focus();
                }}
                className="p-1 rounded-full text-white/60 hover:text-white shrink-0"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </form>
        </div>
      </div>

      {typing ? (
        /* Typing: name suggestions only. Tapping one runs that search. */
        <div className={"max-w-7xl mx-auto" + (text.trim() ? " sm:px-6" : "")}>
          {!text.trim() ? (
            <TrendingBlock onPick={runSearch} />
          ) : suggestions.length === 0 ? (
            <p className="text-muted-foreground text-center py-16 px-4">
              {suggesting || liveTerm !== text.trim() ? "Searching…" : `No matches for "${text.trim()}".`}
            </p>
          ) : (
            <ul>
              {suggestions.map((title) => (
                <li key={title}>
                  <button
                    type="button"
                    onClick={() => runSearch(title)}
                    className="w-full flex items-center gap-3 px-4 py-3.5 text-left text-sm text-white border-b border-white/5 hover:bg-white/5 active:bg-white/10"
                  >
                    <SearchIcon className="h-4 w-4 text-white/40 shrink-0" />
                    <span className="flex-1 truncate">{title}</span>
                    <ArrowUpLeft className="h-4 w-4 text-white/40 shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className={!term ? "" : "max-w-7xl mx-auto px-4 sm:px-6 py-6"}>
          {!term ? (
            <TrendingBlock onPick={runSearch} />
          ) : isFetching && movies.length === 0 ? (
            <p className="text-muted-foreground text-center py-16">Searching…</p>
          ) : movies.length === 0 ? (
            <p className="text-muted-foreground text-center py-16">No matches for "{term}". Try a different title.</p>
          ) : (
            <>
              <p className="text-sm text-white/50 mb-4">
                {movies.length} result{movies.length === 1 ? "" : "s"} for <span className="text-gradient-neon font-semibold">"{term}"</span>
              </p>
              <div className="-mx-[11px] sm:mx-0 grid grid-cols-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-[5px] sm:gap-3">
                {movies.map((m: any) => <MovieCard key={m.id} movie={m} />)}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
