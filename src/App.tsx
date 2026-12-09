import { useState } from "react";
import TopNavigation from "./components/TopNavigation";
import BottomInformation from "./components/BottomInformation";
import SystemDetailPanel from "./components/SystemDetailPanel";
import UniverseScene from "./components/universe/UniverseScene";
import { ERP_NODE, findNode } from "./data/systems";

export default function App() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [centerId, setCenterId] = useState<string>(ERP_NODE.id);
  const selectedNode = findNode(selectedId);

  const handleSelect = (id: string | null) => {
    setSelectedId(id);
    if (id) setCenterId(id);
  };

  return (
    <div className="universe-bg relative h-full w-full overflow-hidden">
      <UniverseScene
        selectedId={selectedId}
        centerId={centerId}
        onSelect={handleSelect}
      />

      {/* Top-left brand mark */}
      <div className="pointer-events-none absolute left-5 top-5 z-20 select-none sm:left-8 sm:top-7">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-sky-400 shadow-[0_0_10px_rgba(56,189,248,0.9)]" />
          <span className="font-display text-[13px] font-semibold tracking-[0.28em] text-slate-200 uppercase">
            SIG Portal
          </span>
        </div>
        <p className="mt-1 pl-4 text-[10px] tracking-[0.2em] text-slate-500 uppercase">
          PT Surya Inti Gas
        </p>
      </div>

      <TopNavigation />
      <SystemDetailPanel
        node={selectedNode}
        onClose={() => setSelectedId(null)}
      />
      <BottomInformation />
    </div>
  );
}
