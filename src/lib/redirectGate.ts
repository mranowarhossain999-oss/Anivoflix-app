import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";

// ---------------------------------------------------------------------------
// Redirect system (Telegram / Facebook channel growth).
//
// Admin sets two links. On the Player / Download pages a visitor's click on
// ANY Play / Download button sends them to Link 1. After the interval
// (default 1 hour) their next click sends them to Link 2, then Link 1
// again, and so on. Clicks inside the interval work normally, so the visitor
// is never stuck in a loop when they come back.
// ---------------------------------------------------------------------------

export type RedirectSettings = {
  is_enabled: boolean;
  link_1: string;
  link_2: string;
  interval_hours: number;
};

export const DEFAULT_REDIRECT: RedirectSettings = {
  is_enabled: false,
  link_1: "",
  link_2: "",
  interval_hours: 1,
};

const REDIRECT_DOC = ["site_settings", "redirect"] as const;
const STATE_KEY = "anivoflix_redirect_state";

/** Adds https:// when missing; only http(s) and tg:// links are allowed. */
export function normalizeRedirectUrl(input: string): string {
  const v = (input || "").trim();
  if (!v) return "";
  if (/^(https?:\/\/|tg:\/\/)/i.test(v)) return v;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return ""; // javascript:, data: ... not allowed
  return `https://${v.replace(/^\/+/, "")}`;
}

export async function fetchRedirectSettings(): Promise<RedirectSettings> {
  try {
    const snap = await getDoc(doc(db, ...REDIRECT_DOC));
    if (!snap.exists()) return DEFAULT_REDIRECT;
    const d = snap.data();
    const hours = Number(d.interval_hours);
    return {
      is_enabled: d.is_enabled === true,
      link_1: normalizeRedirectUrl(String(d.link_1 ?? "")),
      link_2: normalizeRedirectUrl(String(d.link_2 ?? "")),
      interval_hours: Number.isFinite(hours) && hours > 0 ? hours : DEFAULT_REDIRECT.interval_hours,
    };
  } catch (error) {
    console.error("Failed to load redirect settings:", error);
    return DEFAULT_REDIRECT;
  }
}

export async function saveRedirectSettings(s: RedirectSettings) {
  await setDoc(doc(db, ...REDIRECT_DOC), {
    is_enabled: s.is_enabled,
    link_1: normalizeRedirectUrl(s.link_1),
    link_2: normalizeRedirectUrl(s.link_2),
    interval_hours: s.interval_hours > 0 ? s.interval_hours : DEFAULT_REDIRECT.interval_hours,
    updated_at: serverTimestamp(),
  });
}

export async function setRedirectEnabled(is_enabled: boolean) {
  await setDoc(doc(db, ...REDIRECT_DOC), { is_enabled, updated_at: serverTimestamp() }, { merge: true });
}

// Settings cache used by the click handler (filled once per page load).
let cached: RedirectSettings = DEFAULT_REDIRECT;

export async function loadRedirectSettings(): Promise<void> {
  if (typeof window === "undefined") return;
  cached = await fetchRedirectSettings();
}

// true: the link opens in a NEW tab (popunder style, the visitor stays on the
// page). false: the link replaces the current page.
const OPEN_IN_NEW_TAB = true;

function openRedirect(url: string): void {
  if (OPEN_IN_NEW_TAB) {
    const w = window.open(url, "_blank");
    if (w) {
      try {
        w.opener = null;
      } catch {
        /* ignore */
      }
      return;
    }
    // Pop-up blocked: fall back to the current tab.
  }
  window.open(url, "_blank");
}

/**
 * Popunder style: any tap/click anywhere on the page triggers the redirect
 * (once per interval). Install this on the Player / Download page only.
 * Returns a cleanup function.
 */
export function installRedirectTouchListener(): () => void {
  if (typeof document === "undefined") return () => {};
  const onClick = () => {
    tryRedirect();
  };
  document.addEventListener("click", onClick, true);
  return () => document.removeEventListener("click", onClick, true);
}

/**
 * Called on every Play / Download click. Returns true when the visitor was
 * sent to a redirect link (the real action must then NOT run).
 */
export function tryRedirect(): boolean {
  if (typeof window === "undefined" || !cached.is_enabled) return false;

  const links = [cached.link_1, cached.link_2].filter(Boolean);
  if (links.length === 0) return false;

  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    const state = raw ? JSON.parse(raw) : {};
    const lastAt = Number(state.lastAt) || 0;
    const next = Number(state.next) || 0;
    const due = !lastAt || Date.now() - lastAt >= cached.interval_hours * 60 * 60 * 1000;
    if (!due) return false;

    const url = links[next % links.length];
    window.localStorage.setItem(STATE_KEY, JSON.stringify({ lastAt: Date.now(), next: (next + 1) % links.length }));
    openRedirect(url);
    return true;
  } catch {
    // Storage unavailable: never block the visitor, just run the normal action.
    return false;
  }
}
