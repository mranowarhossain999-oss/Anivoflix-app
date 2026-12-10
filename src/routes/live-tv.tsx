import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Radio, Tv, Search, SkipBack, SkipForward, RotateCw, X, Maximize } from "lucide-react";
import { Header } from "@/components/Header";
import { cn } from "@/lib/utils";
import { StatusTag, useChannelStatus } from "@/lib/channelStatus";

export const Route = createFileRoute("/live-tv")({
  head: () => ({
    meta: [
      { title: "Live TV — AnivoFlix" },
      { name: "description", content: "Watch free live TV channels on AnivoFlix — Bangladesh, India, sports, movies, kids, news and music." },
      { property: "og:title", content: "Live TV — AnivoFlix" },
      { property: "og:description", content: "Watch free live TV channels on AnivoFlix." },
    ],
    links: [{ rel: "canonical", href: "https://anivoflix.com/live-tv" }],
  }),
  component: LiveTvPage,
});

/* ------------------------------------------------------------------ */
/* Channel sources (public M3U playlists maintained by iptv-org)       */
/* ------------------------------------------------------------------ */

const IPTV = "https://iptv-org.github.io/iptv";

const ALL_KEY = "all";

const SOURCES = [
  // Every channel from all tabs below, merged into one list without duplicates.
  { key: ALL_KEY, label: "All Channels", url: "" },
  { key: "bd", label: "Bangladesh", url: `${IPTV}/countries/bd.m3u` },
  { key: "in", label: "India", url: `${IPTV}/countries/in.m3u` },
  { key: "ben", label: "Bengali", url: `${IPTV}/languages/ben.m3u` },
  { key: "hin", label: "Hindi", url: `${IPTV}/languages/hin.m3u` },
  { key: "sports", label: "Sports", url: `${IPTV}/categories/sports.m3u` },
  { key: "movies", label: "Movies", url: `${IPTV}/categories/movies.m3u` },
  { key: "kids", label: "Kids", url: `${IPTV}/categories/kids.m3u` },
  { key: "news", label: "News", url: `${IPTV}/categories/news.m3u` },
  { key: "music", label: "Music", url: `${IPTV}/categories/music.m3u` },
] as const;

const PAGE_SIZE = 48;

type Channel = { name: string; logo: string; group: string; url: string };
type Status = "idle" | "loading" | "playing" | "buffering" | "error";

/* ------------------------------------------------------------------ */
/* M3U parser                                                          */
/* ------------------------------------------------------------------ */

function parseM3U(text: string, httpsOnly: boolean): Channel[] {
  const out: Channel[] = [];
  const seen = new Set<string>();
  let meta: { name: string; logo: string; group: string } | null = null;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith("#EXTINF")) {
      // The channel name comes after the first comma that follows the last quoted attribute.
      const lastQuote = line.lastIndexOf('"');
      const comma = line.indexOf(",", lastQuote + 1);
      const name = comma === -1 ? "" : line.slice(comma + 1).trim();
      const logo = line.match(/tvg-logo="([^"]*)"/)?.[1] ?? "";
      const group = line.match(/group-title="([^"]*)"/)?.[1] ?? "";
      meta = { name: name || "Unknown", logo, group };
    } else if (!line.startsWith("#")) {
      if (meta && /^https?:\/\//i.test(line)) {
        // An https page cannot play http streams (mixed content), so skip them there.
        const blocked = httpsOnly && line.toLowerCase().startsWith("http://");
        if (!blocked && !seen.has(line)) {
          seen.add(line);
          out.push({ ...meta, url: line });
        }
      }
      meta = null;
    }
  }
  return out;
}

async function fetchChannels(url: string): Promise<Channel[]> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to load channel list");
  const text = await res.text();
  return parseM3U(text, window.location.protocol === "https:");
}

// Same channel with a different spelling/quality tag (HD, SD ...) counts as a duplicate.
function nameKey(n: string): string {
  return n
    .toLowerCase()
    .replace(/\b(hd|sd|fhd|uhd)\b/g, "")
    .replace(/[^a-z0-9\u0980-\u09ff]/g, "");
}

/* ------------------------------------------------------------------ */
/* hls.js loader (loaded on demand from a CDN, no npm install needed)  */
/* ------------------------------------------------------------------ */

let hlsPromise: Promise<any> | null = null;

function loadHls(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if ((window as any).Hls) return Promise.resolve((window as any).Hls);
  if (!hlsPromise) {
    hlsPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js";
      s.async = true;
      s.onload = () => resolve((window as any).Hls);
      s.onerror = () => {
        hlsPromise = null;
        reject(new Error("hls.js failed to load"));
      };
      document.head.appendChild(s);
    });
  }
  return hlsPromise;
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

function LiveTvPage() {
  const [sourceKey, setSourceKey] = useState<string>("bd");
  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [current, setCurrent] = useState<Channel | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [retryKey, setRetryKey] = useState(0);
  // What actually happened when a channel was played (overrides the background check).
  const [played, setPlayed] = useState<Record<string, boolean>>({});
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerBoxRef = useRef<HTMLDivElement | null>(null);
  const [muted, setMuted] = useState(false);

  // Opened from a home-page channel card (/live-tv?play=<stream url>): start that
  // channel. Only streams found in our own playlists are accepted.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("play");
    if (!wanted) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem("anivoflix_play") ?? "null");
      if (saved?.url === wanted) {
        setCurrent({ name: String(saved.name), logo: String(saved.logo ?? ""), group: "", url: wanted });
        return;
      }
    } catch {
      // fall back to the playlist lookup below
    }
    let cancelled = false;
    const find = async () => {
      for (const s of SOURCES.filter((x) => ["bd", "in", "ben"].includes(x.key))) {
        try {
          const match = (await fetchChannels(s.url)).find((c) => c.url === wanted);
          if (cancelled) return;
          if (match) {
            // Do not override a channel the visitor has picked in the meantime.
            setCurrent((prev) => prev ?? match);
            return;
          }
        } catch {
          // try the next playlist
        }
      }
    };
    void find();
    return () => {
      cancelled = true;
    };
  }, []);

  const queryClient = useQueryClient();
  const source = SOURCES.find((s) => s.key === sourceKey) ?? SOURCES[0];

  const {
    data: channels = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["live-tv", source.key],
    queryFn: async () => {
      if (source.key === ALL_KEY) {
        const lists = await Promise.allSettled(
          SOURCES.filter((s) => s.key !== ALL_KEY).map((s) =>
            queryClient.fetchQuery({
              queryKey: ["live-tv", s.key],
              queryFn: () => fetchChannels(s.url),
              staleTime: 10 * 60 * 1000,
            }),
          ),
        );
        const seenUrl = new Set<string>();
        const seenName = new Set<string>();
        const all: Channel[] = [];
        const add = (c: Channel) => {
          const k = nameKey(c.name);
          if (seenUrl.has(c.url) || (k && seenName.has(k))) return;
          seenUrl.add(c.url);
          if (k) seenName.add(k);
          all.push(c);
        };
        for (const r of lists) if (r.status === "fulfilled") r.value.forEach(add);
        if (!all.length) throw new Error("Failed to load channel list");
        return all;
      }
      return fetchChannels(source.url);
    },
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return channels;
    return channels.filter((c) => c.name.toLowerCase().includes(q) || c.group.toLowerCase().includes(q));
  }, [channels, query]);

  /* ---------- playback ---------- */
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !current) return;

    let hls: any = null;
    let cancelled = false;
    let timeout: number | undefined;
    let netRetries = 0;
    let mediaRetries = 0;
    const url = current.url;

    setStatus("loading");

    const fail = () => {
      if (cancelled) return;
      window.clearTimeout(timeout);
      setStatus("error");
      setPlayed((prev) => ({ ...prev, [url]: false }));
    };
    const onPlaying = () => {
      window.clearTimeout(timeout);
      if (cancelled) return;
      setStatus("playing");
      setPlayed((prev) => ({ ...prev, [url]: true }));
    };
    const onWaiting = () => {
      if (!cancelled) setStatus((s) => (s === "playing" ? "buffering" : s));
    };

    video.addEventListener("playing", onPlaying);
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("error", fail);

    // Give up if nothing plays within 25 seconds.
    timeout = window.setTimeout(fail, 25000);

    // Browsers may block autoplay with sound on a freshly opened page:
    // in that case start muted and let the visitor turn the sound on.
    const autoPlay = () => {
      video.play().catch((err) => {
        if (cancelled || err?.name !== "NotAllowedError") return;
        video.muted = true;
        video.play().catch(() => {});
      });
    };
    const playNative = () => {
      video.src = url;
      autoPlay();
    };
    const canNativeHls = !!video.canPlayType("application/vnd.apple.mpegurl");
    const isDirectFile = /\.(mp4|webm|ogg)(\?|#|$)/i.test(url);

    const start = async () => {
      if (isDirectFile) return playNative();
      try {
        const Hls = await loadHls();
        if (cancelled) return;
        if (Hls && Hls.isSupported()) {
          hls = new Hls({
            enableWorker: true,
            manifestLoadingMaxRetry: 1,
            levelLoadingMaxRetry: 2,
            fragLoadingMaxRetry: 2,
          });
          hls.on(Hls.Events.ERROR, (_e: unknown, data: any) => {
            if (!data?.fatal) return;
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR && netRetries < 1) {
              netRetries++;
              hls.startLoad();
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 2) {
              mediaRetries++;
              hls.recoverMediaError();
            } else {
              fail();
            }
          });
          hls.on(Hls.Events.MANIFEST_PARSED, autoPlay);
          hls.loadSource(url);
          hls.attachMedia(video);
        } else if (canNativeHls) {
          playNative();
        } else {
          fail();
        }
      } catch {
        // hls.js could not be loaded — try the browser's own HLS support (Safari / iOS).
        if (canNativeHls) playNative();
        else fail();
      }
    };
    start();

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
      video.removeEventListener("playing", onPlaying);
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("error", fail);
      if (hls) hls.destroy();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [current, retryKey]);

  const checked = useChannelStatus(filtered.slice(0, visible).map((c) => c.url));

  const shown = filtered;

  /* ---------- helpers ---------- */
  const currentIndex = current ? shown.findIndex((c) => c.url === current.url) : -1;

  const step = (dir: 1 | -1) => {
    if (!shown.length) return;
    const i = currentIndex === -1 ? 0 : (currentIndex + dir + shown.length) % shown.length;
    setCurrent(shown[i]);
    if (i >= visible) setVisible(i + PAGE_SIZE);
  };

  const goFullscreen = () => {
    const box: any = playerBoxRef.current;
    const video: any = videoRef.current;
    try {
      if (box?.requestFullscreen) void box.requestFullscreen();
      else if (box?.webkitRequestFullscreen) box.webkitRequestFullscreen();
      else if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen(); // iPhone Safari
    } catch {
      // fullscreen not allowed — the video's own controls still have a fullscreen button
    }
  };

  const changeSource = (key: string) => {
    setSourceKey(key);
    setVisible(PAGE_SIZE);
  };

  const pick = (c: Channel) => {
    if (current?.url === c.url) setRetryKey((k) => k + 1);
    else setCurrent(c);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-3 pb-2">
        <h1 className="flex items-center gap-2 text-lg sm:text-2xl font-black tracking-tight">
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-pink-200 to-pink-500">Live TV</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2 py-0.5 text-[9px] sm:text-[10px] font-black uppercase tracking-wider text-white">
            <span className="h-1 w-1 rounded-full bg-white animate-pulse" /> Live
          </span>
        </h1>
        <p className="text-white/50 text-[11px] sm:text-xs mt-0.5">Free live channels — pick one and start watching.</p>
      </div>

      {/* Player (sticks under the header on mobile so it stays visible while browsing channels) */}
      <div className="sticky top-16 sm:top-20 z-30 bg-background pb-3 md:static">
        <div className="mx-auto md:max-w-4xl md:px-6">
          <div ref={playerBoxRef} className="relative aspect-video overflow-hidden bg-black md:rounded-2xl md:border md:border-white/10">
            <video
              ref={videoRef}
              className="absolute inset-0 h-full w-full bg-black"
              controls
              playsInline
              onVolumeChange={(e) => setMuted(e.currentTarget.muted)}
            />

            {muted && status === "playing" && (
              <button
                type="button"
                onClick={() => {
                  if (videoRef.current) videoRef.current.muted = false;
                }}
                className="absolute left-3 top-3 z-10 rounded-full bg-pink-500 px-4 py-2 text-xs font-bold text-white"
              >
                🔊 সাউন্ড চালু করুন
              </button>
            )}

            {status === "idle" && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/50">
                <Tv className="h-10 w-10" />
                <p className="text-sm font-semibold">একটি চ্যানেল বেছে নিন</p>
                <p className="text-xs">Select a channel to start</p>
              </div>
            )}

            {status === "loading" && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-white">
                <div className="h-9 w-9 rounded-full border-2 border-white/20 border-t-pink-500 animate-spin" />
                <p className="text-sm font-semibold">লোডিং হচ্ছে</p>
                <p className="text-xs text-white/60">Loading...</p>
              </div>
            )}

            {status === "buffering" && (
              <div className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/60 p-2">
                <div className="h-5 w-5 rounded-full border-2 border-white/20 border-t-pink-500 animate-spin" />
              </div>
            )}

            {status === "error" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 px-4 text-center text-white">
                <p className="text-sm font-bold">এই চ্যানেলটি এখন চালু নেই</p>
                <p className="text-xs text-white/60">This channel isn't working right now.</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setRetryKey((k) => k + 1)}
                    className="rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold hover:bg-white/15"
                  >
                    আবার চেষ্টা
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    className="rounded-lg bg-pink-500 px-4 py-2 text-xs font-bold text-white hover:bg-pink-400"
                  >
                    পরের চ্যানেল
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="mt-2 flex items-center gap-2 px-3 md:px-0">
            <div className="min-w-0 flex-1">
              {current ? (
                <p className="flex items-center gap-2 text-sm font-bold">
                  <span className="shrink-0 rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider">Live</span>
                  <span className="truncate">{current.name}</span>
                </p>
              ) : (
                <p className="text-sm text-white/40">Nothing playing</p>
              )}
            </div>
            <button
              type="button"
              aria-label="Full screen"
              disabled={!current}
              onClick={goFullscreen}
              className="rounded-full border border-pink-300/40 bg-pink-400/15 p-2 text-pink-200 transition hover:bg-pink-400/25 disabled:opacity-30"
            >
              <Maximize className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Previous channel"
              disabled={!shown.length}
              onClick={() => step(-1)}
              className="rounded-full border border-pink-300/40 bg-pink-400/15 p-2 text-pink-200 transition hover:bg-pink-400/25 disabled:opacity-30"
            >
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Reload stream"
              disabled={!current}
              onClick={() => setRetryKey((k) => k + 1)}
              className="rounded-full border border-pink-300/40 bg-pink-400/15 p-2 text-pink-200 transition hover:bg-pink-400/25 disabled:opacity-30"
            >
              <RotateCw className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next channel"
              disabled={!shown.length}
              onClick={() => step(1)}
              className="rounded-full border border-pink-300/40 bg-pink-400/15 p-2 text-pink-200 transition hover:bg-pink-400/25 disabled:opacity-30"
            >
              <SkipForward className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Source tabs + search */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6">
        <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
          {SOURCES.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => changeSource(s.key)}
              className={cn(
                "shrink-0 px-4 py-2 rounded-full text-xs font-black uppercase tracking-wider transition-all whitespace-nowrap",
                sourceKey === s.key
                  ? "bg-pink-500 text-white"
                  : "bg-white/[0.06] text-white/70 hover:bg-white/10 hover:text-white",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="mt-2 flex h-10 items-center rounded-full border border-white/10 bg-white/5 px-3 transition focus-within:border-pink-400">
          <Search className="h-4 w-4 shrink-0 text-white/50" />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisible(PAGE_SIZE);
            }}
            placeholder="Search channels"
            aria-label="Search channels"
            className="min-w-0 w-full bg-transparent px-2 text-sm text-white outline-none placeholder:text-white/40"
          />
          {query && (
            <button type="button" aria-label="Clear search" onClick={() => setQuery("")} className="text-white/50 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {!isLoading && !isError && (
          <p className="mt-2 text-[11px] text-white/40">{shown.length} channels</p>
        )}
      </div>

      {/* Channel grid */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 pb-10 mt-3">
        {isLoading ? (
          <div className="flex flex-col items-center gap-2 py-16 text-white/70">
            <div className="h-8 w-8 rounded-full border-2 border-white/20 border-t-pink-500 animate-spin" />
            <p className="text-sm font-semibold">লোডিং হচ্ছে</p>
            <p className="text-xs text-white/50">Loading...</p>
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center text-white/60">
            <p className="text-sm">চ্যানেল লিস্ট লোড করা যায়নি।</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="rounded-lg bg-pink-500 px-5 py-2 text-xs font-bold text-white hover:bg-pink-400"
            >
              আবার চেষ্টা করুন
            </button>
          </div>
        ) : shown.length === 0 ? (
          <div className="py-16 text-center text-white/40">No channels found.</div>
        ) : (
          <>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-4">
              {shown.slice(0, visible).map((c) => (
                <ChannelCard
                  key={c.url}
                  channel={c}
                  active={current?.url === c.url}
                  online={played[c.url] ?? checked[c.url]}
                  onPick={() => pick(c)}
                />
              ))}
            </div>
            {visible < shown.length && (
              <div className="flex justify-center mt-8">
                <button
                  type="button"
                  onClick={() => setVisible((n) => n + PAGE_SIZE)}
                  className="px-7 py-3 rounded-xl bg-white/10 border border-white/15 text-white font-semibold hover:bg-white/15 transition"
                >
                  Show More
                </button>
              </div>
            )}
          </>
        )}

        <p className="mt-8 flex items-start gap-2 text-[11px] leading-relaxed text-white/35">
          <Radio className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            চ্যানেলগুলো তৃতীয় পক্ষের পাবলিক সোর্স থেকে আসে, AnivoFlix এগুলো হোস্ট করে না। কোনো চ্যানেল না চললে অন্য চ্যানেল চেষ্টা করুন। / Streams come from third-party public sources and some may be offline.
          </span>
        </p>
      </div>
    </div>
  );
}

function ChannelCard({
  channel,
  active,
  online,
  onPick,
}: {
  channel: Channel;
  active: boolean;
  online: boolean | undefined;
  onPick: () => void;
}) {
  const [logoFailed, setLogoFailed] = useState(false);
  const showLogo = !!channel.logo && !logoFailed;

  return (
    <button
      type="button"
      onClick={onPick}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-[4px] border bg-white/[0.04] text-left transition",
        active ? "border-pink-400 ring-2 ring-pink-400/60" : "border-white/10 hover:border-white/25 hover:bg-white/[0.08]",
        online === false && !active && "opacity-60",
      )}
    >
      <div className="flex aspect-video items-center justify-center bg-white/[0.06] p-2">
        {showLogo ? (
          <img
            src={channel.logo}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setLogoFailed(true)}
            className="h-full w-full object-contain"
          />
        ) : (
          <Tv className="h-7 w-7 text-white/30" />
        )}
      </div>
      <p className="line-clamp-2 min-h-[2.4rem] px-2 py-1.5 text-[11px] font-bold leading-tight text-white/90">{channel.name}</p>
      {active && (
        <span className="absolute left-1.5 top-1.5 rounded bg-red-600 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-white">
          Live
        </span>
      )}
      <StatusTag online={online} />
    </button>
  );
}
