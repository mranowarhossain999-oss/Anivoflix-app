import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Tv } from "lucide-react";
import { StatusTag, useChannelStatus } from "@/lib/channelStatus";

const IPTV = "https://iptv-org.github.io/iptv";
const SOURCES = [`${IPTV}/countries/bd.m3u`, `${IPTV}/countries/in.m3u`, `${IPTV}/languages/ben.m3u`];
const MAX_CARDS = 12;
// These channels are shown first (in this order) when the playlists contain them.
const PINNED = [/star\s*jalsh?a(?!\s*movies)/i, /zee\s*bangla(?!\s*(cinema|sonar))/i];

type Channel = { name: string; logo: string; url: string };

function parseChannels(text: string): Channel[] {
  const out: Channel[] = [];
  let meta: { name: string; logo: string } | null = null;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("#EXTINF")) {
      const lastQuote = line.lastIndexOf('"');
      const comma = line.indexOf(",", lastQuote + 1);
      const name = comma === -1 ? "" : line.slice(comma + 1).trim();
      const logo = line.match(/tvg-logo="([^"]*)"/)?.[1] ?? "";
      meta = { name: name || "Unknown", logo };
    } else if (!line.startsWith("#")) {
      if (meta && /^https:\/\//i.test(line)) out.push({ ...meta, url: line });
      meta = null;
    }
  }
  return out;
}

async function fetchRow(): Promise<Channel[]> {
  const results = await Promise.allSettled(
    SOURCES.map(async (url) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to load channel list");
      return parseChannels(await res.text());
    }),
  );
  const all = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));

  const out: Channel[] = [];
  const seen = new Set<string>();
  const add = (c: Channel) => {
    if (seen.has(c.name) || out.length >= MAX_CARDS) return;
    seen.add(c.name);
    out.push(c);
  };
  for (const pattern of PINNED) {
    const match = all.find((c) => pattern.test(c.name));
    if (match) add(match);
  }
  all.filter((c) => c.logo).forEach(add);
  return out;
}

export function LiveTvRow() {
  const { data: channels = [], isLoading } = useQuery({
    queryKey: ["home", "live-tv-row"],
    queryFn: fetchRow,
    staleTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 0,
  });

  const online = useChannelStatus(channels.map((c) => c.url));

  if (!isLoading && channels.length === 0) return null;

  return (
    <section className="w-full border-y-2 border-pink-500 bg-pink-500/[0.06] py-2.5">
      <div className="flex items-center gap-2 px-3 pb-2">
        <span className="w-1 h-4 rounded-full bg-gradient-to-b from-purple-500 to-pink-400" />
        <h2 className="text-base sm:text-xl font-bold tracking-tight text-white">Live TV</h2>
        <span className="inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-white">
          <span className="h-1 w-1 rounded-full bg-white animate-pulse" /> Live
        </span>
        <span className="flex-1" />
        <a href="/live-tv" className="text-xs font-bold text-pink-300 hover:text-pink-200">
          See all ›
        </a>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar px-3 pb-0.5">
        {isLoading
          ? Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="w-24 sm:w-32 shrink-0 aspect-[4/3] rounded-[4px] bg-white/[0.05]" />
            ))
          : channels.map((c) => <LiveCard key={c.url} channel={c} online={online[c.url]} />)}
      </div>
    </section>
  );
}

function LiveCard({ channel, online }: { channel: Channel; online: boolean | undefined }) {
  const [failed, setFailed] = useState(false);
  return (
    <a
      href={`/live-tv?play=${encodeURIComponent(channel.url)}`}
      onClick={() => {
        // Hand the channel to the Live TV page so it can start playing at once.
        try {
          sessionStorage.setItem("anivoflix_play", JSON.stringify(channel));
        } catch {
          // the Live TV page will look the channel up in the playlists instead
        }
      }}
      className="relative w-24 sm:w-32 shrink-0 overflow-hidden rounded-[4px] border border-white/10 bg-white/[0.04] transition hover:border-pink-400/60"
    >
      <StatusTag online={online} />
      <div className="flex aspect-video items-center justify-center bg-white/[0.06] p-1.5">
        {!failed ? (
          <img
            src={channel.logo}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="h-full w-full object-contain"
          />
        ) : (
          <Tv className="h-5 w-5 text-white/30" />
        )}
      </div>
      <p className="truncate px-1.5 py-1 text-[10px] font-bold text-white/90">{channel.name}</p>
    </a>
  );
}
