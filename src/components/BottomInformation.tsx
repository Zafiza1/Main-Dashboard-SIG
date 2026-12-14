import { motion } from "framer-motion";

export default function BottomInformation() {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 pb-5 sm:pb-7">
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.6, duration: 1 }}
        className="text-center text-[10px] font-medium tracking-[0.35em] uppercase text-slate-500 sm:text-[11px]"
      >
        SIG Digital Ecosystem · Central System Portal
      </motion.p>
      <motion.p
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.9, duration: 1 }}
        className="text-center text-[10px] tracking-wide text-slate-600 sm:text-[11px]"
      >
        Scroll to zoom · Drag to move · Click to open · Double-click to enter
      </motion.p>
    </div>
  );
}
