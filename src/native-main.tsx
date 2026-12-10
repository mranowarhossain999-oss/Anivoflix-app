import { createRoot } from "react-dom/client";
import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createHashHistory, createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.native.gen";
import { initNativeShell } from "./native-shell";
import { installAdWindow } from "./native-ads";
import "./styles.css";

installAdWindow();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10 * 60 * 1000,
      gcTime: 60 * 60 * 1000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      retry: 1,
    },
  },
});

// Hash history (#/movies) works from the app's local files with no server rewrite rules.
const router = createRouter({
  routeTree,
  history: createHashHistory(),
  context: { queryClient },
  scrollRestoration: true,
  defaultPreload: "intent",
  defaultPreloadStaleTime: 60 * 1000,
  defaultPendingMs: 0,
});

createRoot(document.getElementById("root")!).render(<RouterProvider router={router} />);
void initNativeShell(router);
