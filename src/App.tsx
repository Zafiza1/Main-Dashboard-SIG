import { useEffect, useMemo, useState } from "react";
import TopNavigation from "./components/TopNavigation";
import BottomInformation from "./components/BottomInformation";
import SystemDetailPanel from "./components/SystemDetailPanel";
import AppleWatchGrid from "./components/AppleWatchGrid";
import FavoritesDock from "./components/FavoritesDock";
import LaunchOverlay from "./components/LaunchOverlay";
import { ERP_NODE, SYSTEMS, findNode } from "./data/systems";
import { useFavorites } from "./hooks/useFavorites";

const ALL_NODES = [ERP_NODE, ...SYSTEMS];
const ALL_IDS = ALL_NODES.map((n) => n.id);

export default function App() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [launchId, setLaunchId] = useState<string | null>(null);
  const { favorites, toggle } = useFavorites(ALL_IDS);
  const selectedNode = findNode(selectedId);

  const favoriteNodes = useMemo(
    () => favorites.map((id) => findNode(id)).filter((n) => n !== null),
    [favorites],
  );

  const launch = (id: string) => {
    setSelectedId(id);
    setLaunchId(id);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (launchId) setLaunchId(null);
      else setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [launchId]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <AppleWatchGrid
        nodes={ALL_NODES}
        favorites={favorites}
        selectedId={selectedId}
        onSelect={setSelectedId}
        onLaunch={launch}
      />

      {/* Top-left brand mark */}
      <div className="pointer-events-none absolute left-5 top-5 z-20 select-none sm:left-8 sm:top-7">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.9)]" />
          <span className="font-display text-[13px] font-semibold uppercase tracking-[0.28em] text-slate-200">
            SIG Portal
          </span>
        </div>
        <p className="mt-1 pl-4 text-[10px] uppercase tracking-[0.2em] text-slate-500">
          PT Surya Inti Gas
        </p>
      </div>

      <TopNavigation />
      <FavoritesDock nodes={favoriteNodes} onSelect={setSelectedId} onLaunch={launch} />
      <SystemDetailPanel
        node={selectedNode}
        isFavorite={selectedId !== null && favorites.includes(selectedId)}
        onToggleFavorite={toggle}
        onLaunch={launch}
        onClose={() => setSelectedId(null)}
      />
      <BottomInformation />
      <LaunchOverlay node={findNode(launchId)} onClose={() => setLaunchId(null)} />
    </div>
  );
}
