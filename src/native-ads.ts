import { registerPlugin } from "@capacitor/core";

const AnivoAds = registerPlugin<{ open(o: { url: string }): Promise<void> }>("AnivoAds");

export const openInApp = (url: string) => void AnivoAds.open({ url }).catch(() => {});

/** Only the app's own page uses this. Popups from player iframes are blocked natively. */
export function installAdWindow() {
  const go = (u?: string | URL) => {
    if (u && String(u) !== "about:blank") openInApp(new URL(String(u), location.href).href);
  };
  window.open = (u?: string | URL) => {
    go(u);
    const loc = { assign: go, replace: go, set href(v: string) { go(v); } };
    return {
      closed: false, focus() {}, blur() {}, close() {}, document: { write() {}, close() {} },
      get location() { return loc; },
      set location(v: any) { go(v); },
    } as unknown as Window;
  };
  document.addEventListener("click", (e) => {
    const a = (e.target as Element | null)?.closest?.("a");
    const href = a?.getAttribute("href");
    if (!href || !/^(https?:|\/\/|tg:|mailto:|intent:)/i.test(href)) return;
    e.preventDefault();
    openInApp(href.startsWith("//") ? "https:" + href : href);
  });
}
