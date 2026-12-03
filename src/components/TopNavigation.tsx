import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, KeyRound, LogOut, User } from "lucide-react";

const MENU_ITEMS = [
  { label: "My Profile", icon: User },
  { label: "Change Password", icon: KeyRound },
];

export default function TopNavigation() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div ref={ref} className="absolute right-5 top-5 z-30 sm:right-8 sm:top-7">
      <button
        onClick={() => setOpen((v) => !v)}
        className="glass group flex items-center gap-3 rounded-full py-1.5 pl-1.5 pr-4 transition-colors hover:border-sky-400/30"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 font-display text-[11px] font-bold tracking-wider text-white shadow-[0_0_16px_rgba(56,189,248,0.5)]">
          ZA
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-[13px] font-medium leading-tight text-slate-100">
            Zafi Aziz
          </span>
          <span className="block text-[10px] leading-tight text-slate-400">
            Administrator
          </span>
        </span>
        <ChevronDown
          size={15}
          className={`text-slate-400 transition-transform duration-300 ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="glass absolute right-0 mt-2 w-52 overflow-hidden rounded-xl p-1.5"
          >
            {MENU_ITEMS.map((item) => (
              <button
                key={item.label}
                onClick={() => setOpen(false)}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-slate-300 transition-colors hover:bg-sky-400/10 hover:text-sky-200"
              >
                <item.icon size={15} className="text-slate-500" />
                {item.label}
              </button>
            ))}
            <div className="mx-2 my-1 h-px bg-slate-400/15" />
            <button
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-rose-300/90 transition-colors hover:bg-rose-400/10"
            >
              <LogOut size={15} className="text-rose-400/70" />
              Logout
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
