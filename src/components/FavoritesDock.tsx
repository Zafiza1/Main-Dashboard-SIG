import { AnimatePresence, motion } from "framer-motion";
import { Star } from "lucide-react";
import type { SystemNode } from "../data/systems";

interface Props {
  nodes: SystemNode[];
  onSelect: (id: string) => void;
  onLaunch: (id: string) => void;
}

/** Quick-access row for the systems the user starred. */
export default function FavoritesDock({ nodes, onSelect, onLaunch }: Props) {
  return (
    <AnimatePresence>
      {nodes.length > 0 && (
        <motion.nav
          aria-label="Favourites"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 12 }}
          className="glass absolute bottom-[76px] left-1/2 z-20 flex -translate-x-1/2 items-center gap-1.5 rounded-full py-1.5 pl-3 pr-1.5 sm:bottom-[88px]"
        >
          <Star size={13} className="mr-1 fill-amber-400 text-amber-400" aria-hidden />
          <AnimatePresence initial={false}>
            {nodes.map((n) => (
              <motion.button
                key={n.id}
                layout
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.5 }}
                whileHover={{ scale: 1.12 }}
                onClick={() => onSelect(n.id)}
                onDoubleClick={() => onLaunch(n.id)}
                aria-label={n.name}
                title={`${n.shortName} · click to open, double-click to enter`}
                className="watch-bubble flex h-9 w-9 items-center justify-center rounded-full outline-none"
                style={{ "--c": n.color } as React.CSSProperties}
              >
                <n.icon size={16} strokeWidth={1.8} className="text-white" />
              </motion.button>
            ))}
          </AnimatePresence>
        </motion.nav>
      )}
    </AnimatePresence>
  );
}
