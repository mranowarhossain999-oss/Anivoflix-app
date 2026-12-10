import { Link } from "@tanstack/react-router";
import { House, Clapperboard, MonitorPlay, Menu, Layers } from "lucide-react";

type NavItem = {
  to: "/" | "/movies" | "/series" | "/library";
  label: string;
  icon: typeof House;
  exact?: boolean;
};

const home: NavItem = { to: "/", label: "Home", icon: House, exact: true };
const movie: NavItem = { to: "/movies", label: "Movie", icon: Clapperboard };
const series: NavItem = { to: "/series", label: "Series", icon: MonitorPlay };
const library: NavItem = { to: "/library", label: "Library", icon: Layers };

/**
 * Fixed bottom navigation, attached to the bottom edge.
 * Order: Home, Movie, Menu, Series, Library.
 * "Menu" opens the header's sidebar (via a window event).
 * Mobile only (md+ uses the header's inline nav).
 */
export function BottomNav() {
  const openMenu = () => window.dispatchEvent(new CustomEvent("anivoflix:open-menu"));

  return (
    <>
      <nav className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-black/60 backdrop-blur-none border-t border-white/10 shadow-[0_-8px_32px_rgba(0,0,0,0.5)] pb-safe">
        <div className="grid grid-cols-5 h-16 items-center px-1">
          <NavLinkItem item={home} />
          <NavLinkItem item={movie} />

          <button
            type="button"
            onClick={openMenu}
            aria-label="Open menu"
            className="group relative flex flex-col items-center justify-center gap-1 text-white/30 hover:text-white transition-all h-full w-full"
          >
            <Menu className="h-5 w-5 transition-all duration-300 group-hover:-translate-y-0.5" strokeWidth={2.5} />
            <span className="text-[9px] font-bold uppercase tracking-wider">Menu</span>
          </button>

          <NavLinkItem item={series} />
          <NavLinkItem item={library} />
        </div>
      </nav>
      <div className="h-16 md:hidden pb-safe" aria-hidden />
    </>
  );
}

function NavLinkItem({ item }: { item: NavItem }) {
  return (
    <Link
      to={item.to}
      activeOptions={item.exact ? { exact: true } : undefined}
      activeProps={{
        className:
          "group relative flex flex-col items-center justify-center h-full w-full",
      }}
      className="group relative flex flex-col items-center justify-center gap-1 text-white/30 hover:text-white transition-all h-full w-full"
    >
      <div className="absolute inset-0 bg-white/[0.02] opacity-0 group-data-[status=active]:opacity-100 transition-opacity" />

      {/* Active Indicator Bar - At the Bottom */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-[3px] bg-pink-500 rounded-t-full opacity-0 group-data-[status=active]:opacity-100 transition-opacity shadow-[0_-2px_10px_rgba(236,72,153,0.5)]" />

      <div className="relative z-10">
        <item.icon
          className="h-5 w-5 transition-all duration-300 group-hover:-translate-y-0.5 group-data-[status=active]:text-pink-500 group-data-[status=active]:drop-shadow-[0_0_8px_rgba(236,72,153,0.6)]"
          strokeWidth={2.5}
        />
      </div>
      <span className="relative z-10 text-[9px] font-bold uppercase tracking-wider group-data-[status=active]:text-white transition-colors">
        {item.label}
      </span>
    </Link>
  );
}
