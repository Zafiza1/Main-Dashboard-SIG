import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import type { SystemNode } from "../data/systems";

interface Props {
  node: SystemNode | null;
  onClose: () => void;
}

/**
 * "Enter the app" transition: the system's colour grows from the centre
 * to fill the screen. A system with a `url` is then opened; the mockup
 * systems have none yet, so the overlay says so and offers a way back.
 */
export default function LaunchOverlay({ node, onClose }: Props) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
    if (!node) return;
    const t = window.setTimeout(() => {
      if (node.url) window.location.assign(node.url);
      else setReady(true);
    }, 900);
    return () => window.clearTimeout(t);
  }, [node]);

  return (
    <AnimatePresence>
      {node && (
        <motion.div
          key={node.id}
          role="dialog"
          aria-modal="true"
          aria-label={`Opening ${node.name}`}
          initial={{ clipPath: "circle(0% at 50% 50%)" }}
          animate={{ clipPath: "circle(150% at 50% 50%)" }}
          exit={{ clipPath: "circle(0% at 50% 50%)", opacity: 0.6 }}
          transition={{ duration: 0.6, ease: [0.65, 0, 0.35, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center"
          style={{
            background: `radial-gradient(circle at 50% 40%, ${node.color}, color-mix(in srgb, ${node.color} 30%, #000) 85%)`,
          }}
        >
          <motion.span
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.25, type: "spring", stiffness: 200, damping: 18 }}
            className="flex h-24 w-24 items-center justify-center rounded-full bg-white/15 shadow-[inset_0_2px_4px_rgba(255,255,255,0.3)]"
          >
            <node.icon size={44} strokeWidth={1.6} className="text-white" />
          </motion.span>
          <motion.h2
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
            className="mt-6 font-display text-2xl font-semibold text-white"
          >
            {node.name}
          </motion.h2>
          <p className="mt-2 text-sm text-white/75" aria-live="polite">
            {ready ? "Demo only — no real system is linked yet." : "Opening…"}
          </p>
          {ready && (
            <motion.button
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={onClose}
              autoFocus
              className="mt-8 flex items-center gap-2 rounded-full bg-black/30 px-5 py-2.5 text-sm font-medium text-white backdrop-blur transition-colors hover:bg-black/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
            >
              <ArrowLeft size={16} />
              Back to portal
            </motion.button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
