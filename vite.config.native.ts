import { defineConfig } from "vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { fileURLToPath } from "node:url";

// Static single-page build used by the Capacitor (Android/iOS) app.
// The website keeps using vite.config.ts (TanStack Start + Cloudflare).
export default defineConfig({
  define: {
    "import.meta.env.VITE_NATIVE_APP": JSON.stringify("true"),
  },
  plugins: [
    tanstackRouter({
      target: "react",
      autoCodeSplitting: false,
      routesDirectory: "./src/routes",
      generatedRouteTree: "./src/routeTree.native.gen.ts",
      // The admin panel and the server-side sitemap are NOT shipped inside the app.
      routeFileIgnorePattern: "adminpanell|^admin\\.|sitemap",
    }),
    tailwindcss(),
    tsConfigPaths(),
    viteReact(),
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    dedupe: ["react", "react-dom", "@tanstack/react-router"],
  },
  // Own public folder: keeps the ad push service worker (public/sw.js) out of the app.
  publicDir: "native-public",
  build: {
    outDir: "dist-native",
    emptyOutDir: true,
    // Old Android WebView cannot read oklch()/color-mix(): emit fallback colours.
    cssMinify: "lightningcss",
    cssTarget: ["chrome87"],
    rollupOptions: { input: "native.html" },
  },
});
