import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Line, OrbitControls, Stars, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import { ERP_NODE, SYSTEMS, type SystemNode } from "../../data/systems";
import OrbitingNode from "./OrbitingNode";

interface Props {
  selectedId: string | null;
  centerId: string;
  onSelect: (id: string | null) => void;
}

const RADIUS = 4.8;
const TILT = 0.28;

const ALL_NODES: SystemNode[] = [ERP_NODE, ...SYSTEMS];

function RingRig({
  ringRef,
  onDragChange,
}: {
  ringRef: React.MutableRefObject<THREE.Group | null>;
  onDragChange?: (v: boolean) => void;
}) {
  const { gl } = useThree();
  const draggingRef = useRef(false);

  useEffect(() => {
    const el = gl.domElement;
    let lastX = 0;
    let lastY = 0;

    const down = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      draggingRef.current = true;
      lastX = e.clientX;
      lastY = e.clientY;
      el.setPointerCapture(e.pointerId);
      onDragChange?.(true);
    };
    const move = (e: PointerEvent) => {
      if (!draggingRef.current || !ringRef.current) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      ringRef.current.rotation.y += dx * 0.009;
      ringRef.current.rotation.x = THREE.MathUtils.clamp(
        ringRef.current.rotation.x + dy * 0.005,
        -0.15,
        TILT + 0.35
      );
    };
    const up = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      draggingRef.current = false;
      onDragChange?.(false);
      try {
        el.releasePointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
    };

    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, [gl, ringRef, onDragChange]);

  return null;
}

export default function UniverseScene({
  selectedId,
  centerId,
  onSelect,
}: Props) {
  const ringRef = useRef<THREE.Group | null>(null);

  const orbiters = useMemo(
    () => ALL_NODES.filter((n) => n.id !== centerId),
    [centerId]
  );
  const slotAngle = (Math.PI * 2) / orbiters.length;

  return (
    <Canvas
      camera={{ position: [0, 3.2, 15], fov: 42, near: 0.1, far: 200 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      style={{ background: "transparent" }}
      onPointerMissed={() => onSelect(null)}
    >
      <Suspense fallback={null}>
        <ambientLight intensity={0.4} color="#93C5FD" />
        <directionalLight position={[6, 10, 6]} intensity={0.8} color="#BFDBFE" />
        <directionalLight position={[-8, -4, -6]} intensity={0.3} color="#38BDF8" />

        <Stars radius={90} depth={50} count={2000} factor={3.2} saturation={0} fade speed={0.4} />
        <Sparkles
          count={80}
          scale={[30, 16, 30]}
          size={1.6}
          speed={0.25}
          opacity={0.4}
          color="#38BDF8"
        />

        {/* Orbit ring — rotates as a ball when dragged */}
        <group ref={ringRef} rotation={[TILT, 0, 0]}>
          <OrbitGuide radius={RADIUS} />
          {ALL_NODES.map((node) => {
            const isCenter = node.id === centerId;
            const slotIdx = orbiters.findIndex((o) => o.id === node.id);
            return (
              <OrbitingNode
                key={node.id}
                node={node}
                slot={isCenter ? 0 : slotIdx * slotAngle}
                centered={isCenter}
                selected={selectedId === node.id}
                onSelect={(id) => onSelect(id)}
              />
            );
          })}
        </group>

        <RingRig ringRef={ringRef} />

        <OrbitControls
          makeDefault
          enablePan={false}
          enableRotate={false}
          enableDamping
          dampingFactor={0.08}
          zoomSpeed={0.8}
          minDistance={9}
          maxDistance={28}
          target={[0, 0, 0]}
        />
      </Suspense>
    </Canvas>
  );
}

function OrbitGuide({ radius }: { radius: number }) {
  const points = useMemoOrbitPoints(radius);
  return (
    <Line
      points={points}
      color="#38BDF8"
      transparent
      opacity={0.12}
      dashed
      dashSize={0.4}
      gapSize={0.3}
      lineWidth={1}
    />
  );
}

function useMemoOrbitPoints(radius: number) {
  return useMemo<[number, number, number][]>(() => {
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      pts.push([Math.sin(a) * radius, 0, Math.cos(a) * radius]);
    }
    return pts;
  }, [radius]);
}
