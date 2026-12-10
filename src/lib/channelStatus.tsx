import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

// Checks whether a stream answers, so channel cards can be tagged Online / Offline.

const TTL = 5 * 60 * 1000;
const PARALLEL = 4;
const TIMEOUT = 8000;
const cache = new Map<string, { ok: boolean; at: number }>();

export async function checkStream(url: string): Promise<boolean> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL) return hit.ok;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  let ok = false;
  try {
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    ok = res.ok;
    if (ok && /\.m3u8(\?|#|$)/i.test(url)) ok = (await res.text()).includes("#EXTM3U");
  } catch {
    ok = false;
  } finally {
    clearTimeout(timer);
    controller.abort(); // never keep downloading a live stream
  }
  cache.set(url, { ok, at: Date.now() });
  return ok;
}

/** url -> true (online) / false (offline); missing while still being checked. */
export function useChannelStatus(urls: string[]): Record<string, boolean> {
  const [result, setResult] = useState<Record<string, boolean>>({});
  const key = urls.join("\n");

  useEffect(() => {
    let cancelled = false;
    const queue = key ? key.split("\n") : [];
    const worker = async () => {
      while (!cancelled && queue.length) {
        const url = queue.shift()!;
        const ok = await checkStream(url);
        if (!cancelled) setResult((prev) => ({ ...prev, [url]: ok }));
      }
    };
    for (let i = 0; i < PARALLEL; i++) void worker();
    return () => {
      cancelled = true;
    };
  }, [key]);

  return result;
}

export function StatusTag({ online }: { online: boolean | undefined }) {
  if (online === undefined) return null;
  return (
    <span
      className={cn(
        "pointer-events-none absolute right-1 top-1 z-10 rounded px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-white",
        online ? "bg-emerald-600" : "bg-red-600",
      )}
    >
      {online ? "● Online" : "Offline"}
    </span>
  );
}
