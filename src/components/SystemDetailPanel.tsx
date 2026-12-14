import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Star, X } from "lucide-react";
import type { SystemNode } from "../data/systems";

interface Props {
  node: SystemNode | null;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onLaunch: (id: string) => void;
  onClose: () => void;
}

export default function SystemDetailPanel({
  node,
  isFavorite,
  onToggleFavorite,
  onLaunch,
  onClose,
}: Props) {
  return (
    <AnimatePresence>
      {node && (
        <motion.aside
          key={node.id}
          aria-label={`${node.name} details`}
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 40 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="glass absolute bottom-4 left-4 right-4 z-30 rounded-2xl p-5 sm:bottom-auto sm:left-auto sm:right-8 sm:top-1/2 sm:w-[340px] sm:-translate-y-1/2 sm:rounded-2xl sm:p-6"
        >
          <div className="absolute right-3 top-3 flex items-center gap-1">
            <button
              onClick={() => onToggleFavorite(node.id)}
              aria-label={isFavorite ? "Remove from favourites" : "Add to favourites"}
              aria-pressed={isFavorite}
              title={isFavorite ? "Remove from favourites" : "Add to favourites"}
              className={`rounded-lg p-1.5 transition-colors hover:bg-white/5 ${
                isFavorite ? "text-amber-400" : "text-slate-500 hover:text-amber-300"
              }`}
            >
              <Star size={16} className={isFavorite ? "fill-amber-400" : ""} />
            </button>
            <button
              onClick={onClose}
              aria-label="Close panel"
              className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-white/5 hover:text-slate-200"
            >
              <X size={16} />
            </button>
          </div>

          <div className="flex items-center gap-3.5">
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border"
              style={{
                color: node.color,
                borderColor: `${node.color}44`,
                background: `${node.color}14`,
                boxShadow: `0 0 24px ${node.color}22`,
              }}
            >
              <node.icon size={22} strokeWidth={1.8} />
            </span>
            <div className="min-w-0 pr-16">
              <h2 className="font-display text-[15px] font-semibold leading-snug text-slate-100">
                {node.name}
              </h2>
              <p className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.2em]" style={{ color: node.color }}>
                {node.category}
              </p>
            </div>
          </div>

          <p className="mt-4 text-[13px] leading-relaxed text-slate-400">
            {node.description}
          </p>

          <div className="mt-4 flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span
                className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
                style={{ background: node.color }}
              />
              <span
                className="relative inline-flex h-2 w-2 rounded-full"
                style={{ background: node.color }}
              />
            </span>
            <span className="text-[11px] font-medium uppercase tracking-[0.15em] text-slate-400">
              {node.status} · mockup only
            </span>
          </div>

          <button
            onClick={() => onLaunch(node.id)}
            className="group mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-[13px] font-semibold text-[#04121f] transition-all"
            style={{
              background: `linear-gradient(135deg, ${node.color}, ${node.color}cc)`,
              boxShadow: `0 4px 20px ${node.color}40`,
            }}
          >
            Open System
            <ArrowUpRight
              size={15}
              className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          </button>
          <p className="mt-2.5 text-center text-[10px] text-slate-500">
            Tip: double-click the icon to enter directly
          </p>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
