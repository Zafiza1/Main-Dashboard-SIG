import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import type { SystemNode } from "../../data/systems";

interface Props {
  node: SystemNode;
  slot: number;
  centered: boolean;
  selected: boolean;
  onSelect: (id: string) => void;
}

const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _offset = new THREE.Vector3();
const _ZERO = new THREE.Vector3();

export default function OrbitingNode({
  node,
  slot,
  centered,
  selected,
  onSelect,
}: Props) {
  const innerRef = useRef<THREE.Group>(null!);
  const floatRef = useRef<THREE.Group>(null!);
  const lensRef = useRef<THREE.Mesh>(null!);
  const lensMatRef = useRef<THREE.MeshBasicMaterial>(null!);
  const antRef = useRef<THREE.Mesh>(null!);
  const linkPosAttr = useRef<THREE.BufferAttribute | null>(null);
  const linkMatRef = useRef<THREE.LineDashedMaterial>(null!);
  const linkRef = useRef<THREE.LineSegments>(null!);
  const [hovered, setHovered] = useState(false);
  const active = hovered || selected || centered;

  const coinRadius = node.size * 1.15;

  // Slot position on the ring (ring group handles rotation)
  const slotPos = useMemo(() => {
    const y = Math.sin(slot * 1.7) * 0.7;
    return new THREE.Vector3(Math.sin(slot) * 4.8, y, Math.cos(slot) * 4.8);
  }, [slot]);

  const linkGeometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(6), 3)
    );
    return g;
  }, []);

  useEffect(() => {
    linkPosAttr.current = linkGeometry.getAttribute(
      "position"
    ) as THREE.BufferAttribute;
    return () => linkGeometry.dispose();
  }, [linkGeometry]);

  useFrame((state, delta) => {
    // Glide between orbit slot and center
    const targetPos = centered ? _ZERO : slotPos;
    innerRef.current.position.x = THREE.MathUtils.damp(
      innerRef.current.position.x,
      targetPos.x,
      5,
      delta
    );
    innerRef.current.position.y = THREE.MathUtils.damp(
      innerRef.current.position.y,
      targetPos.y,
      5,
      delta
    );
    innerRef.current.position.z = THREE.MathUtils.damp(
      innerRef.current.position.z,
      targetPos.z,
      5,
      delta
    );

    const scaleTarget = centered ? 1.2 : active ? 1.45 : 1;
    const s = THREE.MathUtils.damp(innerRef.current.scale.x, scaleTarget, 8, delta);
    innerRef.current.scale.setScalar(s);

    // Spoke line: center -> node (collapses automatically when centered)
    const p = innerRef.current.position;
    const len = p.length();
    const attr = linkPosAttr.current;
    if (attr) {
      attr.setXYZ(0, 0, 0, 0);
      attr.setXYZ(1, p.x, p.y, p.z);
      attr.needsUpdate = true;
      linkRef.current.computeLineDistances();
      linkMatRef.current.opacity = THREE.MathUtils.clamp(
        len / 2.5,
        0,
        1
      ) * (active ? 0.55 : 0.2);
    }

    // "Ant" dot travelling center -> node -> center along the spoke
    const t = (state.clock.elapsedTime * 0.22 + slot * 0.13) % 2;
    const tri = t < 1 ? t : 2 - t;
    antRef.current.position.set(p.x * tri, p.y * tri, p.z * tri);
    antRef.current.visible = !centered && len > 0.4;

    // Magnifier lens ring fades in on approach
    lensMatRef.current.opacity = THREE.MathUtils.damp(
      lensMatRef.current.opacity,
      active && !centered ? 0.95 : 0,
      10,
      delta
    );
    lensRef.current.scale.setScalar(
      THREE.MathUtils.damp(lensRef.current.scale.x, active && !centered ? 1.15 : 1, 10, delta)
    );

    // Lean toward the pointer while hovered
    if (hovered && !centered) {
      const cam = state.camera;
      _right.set(1, 0, 0).applyQuaternion(cam.quaternion);
      _up.set(0, 1, 0).applyQuaternion(cam.quaternion);
      _offset
        .set(0, 0, 0)
        .addScaledVector(_right, state.pointer.x * 0.8)
        .addScaledVector(_up, state.pointer.y * 0.8);
    } else {
      _offset.set(0, 0, 0);
    }
    floatRef.current.position.x = THREE.MathUtils.damp(
      floatRef.current.position.x,
      _offset.x,
      8,
      delta
    );
    floatRef.current.position.y = THREE.MathUtils.damp(
      floatRef.current.position.y,
      _offset.y,
      8,
      delta
    );
    floatRef.current.position.z = THREE.MathUtils.damp(
      floatRef.current.position.z,
      _offset.z + (active && !centered ? 0.7 : 0),
      8,
      delta
    );
  });

  return (
    <group>
      {/* Spoke from ERP center to node (ring-local space) */}
      <lineSegments ref={linkRef} geometry={linkGeometry}>
        <lineDashedMaterial
          ref={linkMatRef}
          color={node.color}
          dashSize={0.3}
          gapSize={0.22}
          transparent
          opacity={0}
        />
      </lineSegments>

      {/* Travelling "ant" dot */}
      <mesh ref={antRef}>
        <sphereGeometry args={[0.055, 10, 10]} />
        <meshBasicMaterial color={node.color} transparent opacity={0.95} />
      </mesh>

      <group
        ref={innerRef}
        onClick={(e) => {
          if (e.delta > 6) return;
          e.stopPropagation();
          onSelect(node.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHovered(false);
          document.body.style.cursor = "auto";
        }}
      >
        <group ref={floatRef}>
          {/* Flat oval coin — the system's own canvas */}
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[coinRadius, coinRadius * 1.04, 0.09, 48]} />
            <meshStandardMaterial
              color="#0A1830"
              emissive={node.color}
              emissiveIntensity={active ? 0.5 : 0.18}
              transparent
              opacity={0.92}
              roughness={0.35}
              metalness={0.55}
            />
          </mesh>

          {/* Colored rim */}
          <mesh position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[coinRadius, 0.022, 8, 64]} />
            <meshBasicMaterial
              color={node.color}
              transparent
              opacity={active ? 0.95 : 0.55}
            />
          </mesh>

          {/* Magnifier lens ring */}
          <mesh ref={lensRef} position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <torusGeometry args={[coinRadius * 1.12, 0.014, 8, 64]} />
            <meshBasicMaterial
              ref={lensMatRef}
              color="#E0F2FE"
              transparent
              opacity={0}
            />
          </mesh>

          {/* Proximity hit-area */}
          <mesh position={[0, 0.3, 0]}>
            <sphereGeometry args={[1.0, 8, 8]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>

          {/* Icon floating above the coin */}
          <Html
            position={[0, 0.7, 0]}
            center
            distanceFactor={9}
            zIndexRange={[30, 0]}
            className="pointer-events-none select-none"
            style={{ zIndex: 30 }}
          >
            <div style={{ transform: "translateZ(0)" }}>
              <node.icon
                size={active ? 40 : 32}
                strokeWidth={1.6}
                style={{
                  color: node.color,
                  filter: active
                    ? `drop-shadow(0 0 12px ${node.color})`
                    : `drop-shadow(0 0 6px ${node.color}88)`,
                  transition: "all 0.25s ease",
                }}
              />
            </div>
          </Html>

          {/* Name label below the coin */}
          <Html
            position={[0, -0.8, 0]}
            center
            distanceFactor={9}
            zIndexRange={[30, 0]}
            className="pointer-events-none select-none"
            style={{ zIndex: 30 }}
          >
            <div className="flex flex-col items-center whitespace-nowrap" style={{ transform: "translateZ(0)" }}>
              <div
                className={`font-display text-[10px] font-medium tracking-[0.18em] uppercase transition-all duration-300 ${
                  active ? "text-white opacity-100" : "text-slate-300/70 opacity-90"
                }`}
                style={
                  active ? { textShadow: `0 0 12px ${node.color}` } : undefined
                }
              >
                {active ? node.name : node.shortName}
              </div>
              <div
                className={`mt-0.5 text-[8px] font-medium tracking-[0.28em] uppercase transition-opacity duration-300 ${
                  active ? "opacity-90" : "opacity-0"
                }`}
                style={{ color: node.color }}
              >
                {node.category}
              </div>
            </div>
          </Html>
        </group>
      </group>
    </group>
  );
}
