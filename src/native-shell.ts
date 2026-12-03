import { App } from "@capacitor/app";
import { StatusBar, Style } from "@capacitor/status-bar";
import type { AnyRouter } from "@tanstack/react-router";

/** Status bar colours + Android hardware back button. Only imported by the native build. */
export async function initNativeShell(router: AnyRouter) {
  document.documentElement.classList.add("native-app");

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
