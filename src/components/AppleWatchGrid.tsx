import { useEffect, useMemo, useRef, useState } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { LocateFixed, Minus, Plus, Star } from "lucide-react";
import type { SystemNode } from "../data/systems";

/**
 * Honeycomb launcher in the style of a smartwatch home screen:
 * round icons packed on a hex grid. Scroll to zoom, drag to pan; icons
 * shrink and fade toward the edge of the screen (fisheye). The first node
 * (the core ERP) always sits in the centre cell; favourites come next so
 * they land closest to it.
 */

interface Cell {
  node: SystemNode;
  x: number; // offset from grid centre at zoom 1, px
  y: number;
  ring: number;
}

// Axial hex directions, starting at "right" and going clockwise.
const HEX_DIRS: Array<[number, number]> = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
];

/** All axial coordinates of ring k (k >= 1), in clockwise order. */
function ringCoords(k: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let q = HEX_DIRS[4][0] * k;
  let r = HEX_DIRS[4][1] * k;
  for (let side = 0; side < 6; side++) {
    for (let step = 0; step < k; step++) {
      out.push([q, r]);
      q += HEX_DIRS[side][0];
      r += HEX_DIRS[side][1];
    }
  }
  return out;
}

/**
 * Centre node at (0,0); the rest fill rings outward. A ring that is only
 * partly filled spreads its nodes evenly so the layout stays balanced.
 */
function layoutCells(nodes: SystemNode[], spacing: number): Cell[] {
  const [centre, ...rest] = nodes;
  const cells: Cell[] = [{ node: centre, x: 0, y: 0, ring: 0 }];
  let k = 1;
  let i = 0;
  while (i < rest.length) {
    const slots = ringCoords(k);
    const count = Math.min(slots.length, rest.length - i);
    for (let j = 0; j < count; j++) {
      const [q, r] = slots[Math.round((j * slots.length) / count) % slots.length];
      cells.push({
        node: rest[i + j],
        x: spacing * (q + r / 2),
        y: spacing * r * (Math.sqrt(3) / 2),
        ring: k,
      });
    }
    i += count;
    k++;
  }
  return cells;
}

function useViewport(ref: React.RefObject<HTMLDivElement | null>) {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

const MIN_ZOOM = 0.55;
const MAX_ZOOM = 1.8;
const DRAG_THRESHOLD = 5;
const SPRING = { type: "spring", stiffness: 260, damping: 30 } as const;

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
const clamp = (v: number, lim: number) => Math.min(lim, Math.max(-lim, v));
/** Past the limit the content follows the pointer at a quarter speed. */
const rubber = (v: number, lim: number) =>
  v > lim ? lim + (v - lim) * 0.25 : v < -lim ? -lim + (v + lim) * 0.25 : v;

interface Props {
  /** nodes[0] is the core system and stays in the centre cell. */
  nodes: SystemNode[];
  favorites: string[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onLaunch: (id: string) => void;
}

export default function AppleWatchGrid({
  nodes,
  favorites,
  selectedId,
  onSelect,
  onLaunch,
}: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const { w, h } = useViewport(viewportRef);

  const short = Math.min(w, h);
  const diameter = Math.round(Math.min(150, Math.max(84, short * 0.17)));
  // Hex rows sit spacing·√3/2 apart; leave room for the label under each bubble.
  const spacing = Math.round(Math.max(diameter * 1.42, (diameter + 48) / (Math.sqrt(3) / 2)));
  // Screen radius in which icons keep full size, and where they reach minimum size.
  const innerR = short * 0.24;
  const outerR = Math.max(innerR + diameter, short * 0.62);

  const ordered = useMemo(() => {
    const [core, ...rest] = nodes;
    const fav = rest.filter((n) => favorites.includes(n.id));
    const other = rest.filter((n) => !favorites.includes(n.id));
    return [core, ...fav, ...other];
  }, [nodes, favorites]);

  const cells = useMemo(() => layoutCells(ordered, spacing), [ordered, spacing]);

  const extent = useRef({ x: 0, y: 0 });
  extent.current = {
    x: Math.max(...cells.map((c) => Math.abs(c.x))),
    y: Math.max(...cells.map((c) => Math.abs(c.y))),
  };

  const panX = useMotionValue(0);
  const panY = useMotionValue(0);
  const zoom = useMotionValue(1);
  const [zoomLabel, setZoomLabel] = useState(100);
  useEffect(() => zoom.on("change", (z) => setZoomLabel(Math.round(z * 100))), [zoom]);

  const settle = () => {
    const z = zoom.get();
    animate(panX, clamp(panX.get(), extent.current.x * z), SPRING);
    animate(panY, clamp(panY.get(), extent.current.y * z), SPRING);
  };

  /** Zoom to z1 keeping the screen point (cx, cy) — relative to centre — fixed. */
  const zoomAt = (z1: number, cx: number, cy: number, smooth: boolean) => {
    const z0 = zoom.get();
    const z = clampZoom(z1);
    const k = z / z0;
    const nx = clamp(cx - (cx - panX.get()) * k, extent.current.x * z);
    const ny = clamp(cy - (cy - panY.get()) * k, extent.current.y * z);
    if (smooth) {
      animate(zoom, z, SPRING);
      animate(panX, nx, SPRING);
      animate(panY, ny, SPRING);
    } else {
      zoom.set(z);
      panX.set(nx);
      panY.set(ny);
    }
  };

  const recentre = () => {
    animate(zoom, 1, SPRING);
    animate(panX, 0, SPRING);
    animate(panY, 0, SPRING);
  };

  const centreOn = (x: number, y: number) => {
    const z = zoom.get();
    animate(panX, -x * z, SPRING);
    animate(panY, -y * z, SPRING);
  };

  // Mouse wheel / trackpad pinch → zoom toward the cursor.
  const zoomAtRef = useRef(zoomAt);
  zoomAtRef.current = zoomAt;
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left - rect.width / 2;
      const cy = e.clientY - rect.top - rect.height / 2;
      const unit = e.deltaMode === 1 ? 16 : 1; // lines → px
      zoomAtRef.current(zoom.get() * Math.exp(-e.deltaY * unit * 0.0015), cx, cy, false);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoom]);

  // Drag to pan. Pointer capture starts only after the threshold so a
  // plain click still reaches the bubble underneath.
  const drag = useRef<{
    id: number;
    sx: number;
    sy: number;
    px: number;
    py: number;
    moved: boolean;
  } | null>(null);
  const suppressClick = useRef(false);

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    panX.stop();
    panY.stop();
    drag.current = {
      id: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      px: panX.get(),
      py: panY.get(),
      moved: false,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      d.moved = true;
      suppressClick.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const z = zoom.get();
    panX.set(rubber(d.px + dx, extent.current.x * z));
    panY.set(rubber(d.py + dy, extent.current.y * z));
  };

  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.moved) {
      settle();
      window.setTimeout(() => (suppressClick.current = false), 0);
    }
  };

  return (
    <div
      ref={viewportRef}
      className="watch-bg absolute inset-0 touch-none select-none overflow-hidden cursor-grab active:cursor-grabbing"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={(e) => {
        if (e.target === e.currentTarget) recentre();
      }}
    >
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-0 w-0">
        {cells.map((cell, index) => (
          <Bubble
            key={cell.node.id}
            cell={cell}
            index={index}
            diameter={diameter}
            innerR={innerR}
            outerR={outerR}
            panX={panX}
            panY={panY}
            zoom={zoom}
            selected={selectedId === cell.node.id}
            favorite={favorites.includes(cell.node.id)}
            onActivate={() => {
              if (suppressClick.current) return;
              onSelect(cell.node.id);
            }}
            onLaunch={() => {
              if (suppressClick.current) return;
              onLaunch(cell.node.id);
            }}
            onKeyboardFocus={() => centreOn(cell.x, cell.y)}
          />
        ))}
      </div>

      {/* Zoom controls (for trackpads without a wheel, and keyboard users) */}
      <div
        className="glass absolute bottom-24 left-5 z-20 flex flex-col items-center rounded-full p-1 sm:bottom-8 sm:left-8"
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <ZoomButton label="Zoom in" onClick={() => zoomAt(zoom.get() * 1.25, 0, 0, true)}>
          <Plus size={15} />
        </ZoomButton>
        <span className="py-0.5 text-[9px] font-medium tabular-nums text-slate-500" aria-live="polite">
          {zoomLabel}%
        </span>
        <ZoomButton label="Zoom out" onClick={() => zoomAt(zoom.get() / 1.25, 0, 0, true)}>
          <Minus size={15} />
        </ZoomButton>
        <div className="my-1 h-px w-5 bg-slate-400/15" />
        <ZoomButton label="Recentre" onClick={recentre}>
          <LocateFixed size={15} />
        </ZoomButton>
      </div>
    </div>
  );
}

function ZoomButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-full text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
    >
      {children}
    </button>
  );
}

interface BubbleProps {
  cell: Cell;
  index: number;
  diameter: number;
  innerR: number;
  outerR: number;
  panX: MotionValue<number>;
  panY: MotionValue<number>;
  zoom: MotionValue<number>;
  selected: boolean;
  favorite: boolean;
  onActivate: () => void;
  onLaunch: () => void;
  onKeyboardFocus: () => void;
}

const MIN_SCALE = 0.32;

function Bubble({
  cell,
  index,
  diameter,
  innerR,
  outerR,
  panX,
  panY,
  zoom,
  selected,
  favorite,
  onActivate,
  onLaunch,
  onKeyboardFocus,
}: BubbleProps) {
  const { node } = cell;
  const isCore = cell.ring === 0;

  // Layout values the motion transforms read; kept in refs/motion values so
  // a resize or a favourite reordering animates instead of jumping.
  const geo = useRef({ diameter, innerR, outerR });
  geo.current = { diameter, innerR, outerR };
  const baseX = useMotionValue(cell.x);
  const baseY = useMotionValue(cell.y);
  useEffect(() => {
    animate(baseX, cell.x, SPRING);
    animate(baseY, cell.y, SPRING);
  }, [cell.x, cell.y, baseX, baseY]);

  // Position on screen relative to the viewport centre.
  const sx = useTransform(() => baseX.get() * zoom.get() + panX.get());
  const sy = useTransform(() => baseY.get() * zoom.get() + panY.get());

  // Fisheye: 1 inside innerR, easing down to MIN_SCALE at outerR.
  const fish = useTransform(() => {
    const { innerR: r0, outerR: r1 } = geo.current;
    const d = Math.hypot(sx.get(), sy.get());
    if (d <= r0) return 1;
    const t = Math.min(1, (d - r0) / (r1 - r0));
    return 1 - t * t * (3 - 2 * t) * (1 - MIN_SCALE);
  });
  const scale = useTransform(() => zoom.get() * fish.get());
  // Shrunk icons are pulled toward the centre so the grid stays tight.
  const pull = () => (1 - fish.get()) * geo.current.diameter * zoom.get() * 0.55;
  const x = useTransform(() => {
    const X = sx.get();
    const d = Math.hypot(X, sy.get()) || 1;
    return X - (X / d) * pull();
  });
  const y = useTransform(() => {
    const Y = sy.get();
    const d = Math.hypot(sx.get(), Y) || 1;
    return Y - (Y / d) * pull();
  });
  const labelOpacity = useTransform(fish, [0.7, 0.95], [0, 1]);
  const iconSize = Math.round(diameter * (isCore ? 0.4 : 0.36));

  return (
    <motion.div
      className="watch-cell pointer-events-auto absolute"
      style={{
        left: -diameter / 2,
        top: -diameter / 2,
        width: diameter,
        height: diameter,
        x,
        y,
        scale,
      }}
    >
      <motion.button
        type="button"
        aria-label={`${node.name} — ${node.category}${favorite ? " (favourite)" : ""}`}
        aria-pressed={selected}
        title={`${node.shortName} · click to open, double-click to enter`}
        initial={{ opacity: 0, scale: 0.2 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{
          delay: 0.15 + cell.ring * 0.12 + index * 0.03,
          type: "spring",
          stiffness: 220,
          damping: 20,
        }}
        whileHover={{ scale: 1.16 }}
        whileTap={{ scale: 0.92 }}
        onClick={onActivate}
        onDoubleClick={(e) => {
          e.stopPropagation();
          onLaunch();
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(":focus-visible")) onKeyboardFocus();
        }}
        className="watch-bubble relative flex h-full w-full items-center justify-center rounded-full outline-none"
        style={{ "--c": node.color } as React.CSSProperties}
      >
        <node.icon
          size={iconSize}
          strokeWidth={1.7}
          className="relative z-10 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.35)]"
        />
        {(selected || isCore) && (
          <span
            aria-hidden
            className={`pointer-events-none absolute -inset-[6px] rounded-full border-2 ${
              selected ? "border-white/90" : "border-white/15"
            }`}
          />
        )}
        {favorite && (
          <span
            aria-hidden
            className="absolute right-[4%] top-[4%] z-20 flex h-[24%] w-[24%] items-center justify-center rounded-full bg-amber-400 shadow-[0_0_0_2px_#000,0_2px_6px_rgba(0,0,0,0.5)]"
          >
            <Star className="h-[58%] w-[58%] fill-white text-white" strokeWidth={0} />
          </span>
        )}
      </motion.button>

      <motion.span
        style={{ opacity: labelOpacity }}
        className="watch-label pointer-events-none absolute left-1/2 top-full mt-2.5 -translate-x-1/2 whitespace-nowrap text-center"
      >
        <span className="block text-[12px] font-medium leading-tight text-slate-100">
          {node.shortName}
        </span>
        {isCore && (
          <span className="mt-0.5 block text-[9px] font-semibold uppercase tracking-[0.22em] text-sky-300/80">
            {node.category}
          </span>
        )}
      </motion.span>
    </motion.div>
  );
}
