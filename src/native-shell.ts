import "./native-fixes.css";
import { App } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";
import type { AnyRouter } from "@tanstack/react-router";

/** Status bar colours, back button and link handling. Only imported by the native build. */
export async function initNativeShell(router: AnyRouter) {
  document.documentElement.classList.add("native-app");

  // Some cards/buttons are plain <a href="/123"> links. In the app they would
  // reload the page without the "#" and land on the home screen, so route them
  // through the router instead.
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.("a");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    const href = a.getAttribute("href");
    if (!href || !href.startsWith("/") || href.startsWith("//")) return;
    e.preventDefault();
    router.history.push(href);
  });

  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: "#0d0e12" });
  } catch {
    /* not available on this platform */
  }

  await App.addListener("backButton", () => {
    if (router.state.location.pathname !== "/") router.history.back();
    else void App.exitApp();
  });
}
