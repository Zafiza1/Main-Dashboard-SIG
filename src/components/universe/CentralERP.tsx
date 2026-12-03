import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { ERP_NODE } from "../../data/systems";

interface Props {
  selected: boolean;
  onSelect: (id: string) => void;
}

export default function CentralERP({ selected, onSelect }: Props) {
  const coreRef = useRef<THREE.Group>(null!);
  const wireRef = useRef<THREE.Mesh>(null!);
  const ringARef = useRef<THREE.Mesh>(null!);
  const ringBRef = useRef<THREE.Mesh>(null!);
  const glowRef = useRef<THREE.Mesh>(null!);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const pulse = 1 + Math.sin(t * 1.6) * 0.035;
    coreRef.current.scale.setScalar(pulse * (selected ? 1.12 : 1));
    coreRef.current.rotation.y += delta * 0.18;
    coreRef.current.rotation.x = Math.sin(t * 0.4) * 0.12;

    wireRef.current.rotation.y -= delta * 0.3;
    wireRef.current.rotation.z += delta * 0.12;
    ringARef.current.rotation.x = Math.PI / 2.4 + Math.sin(t * 0.5) * 0.15;
    ringARef.current.rotation.z += delta * 0.35;
    ringBRef.current.rotation.x = -Math.PI / 3 + Math.cos(t * 0.4) * 0.15;
    ringBRef.current.rotation.y += delta * 0.28;

    const glowMat = glowRef.current.material as THREE.MeshBasicMaterial;
    glowMat.opacity = 0.1 + Math.sin(t * 1.6) * 0.03 + (selected ? 0.05 : 0);
  });

  return (
    <group>
      {/* Halo glow */}
      <mesh ref={glowRef}>
        <sphereGeometry args={[2.6, 32, 32]} />
        <meshBasicMaterial
          color="#38BDF8"
          transparent
          opacity={0.1}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      <pointLight color="#38BDF8" intensity={26} distance={22} decay={2} />
      <pointLight color="#22D3EE" intensity={10} distance={12} decay={2} position={[2, 1, 2]} />

      <group
        ref={coreRef}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(ERP_NODE.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "auto";
        }}
      >
        {/* Core */}
        <mesh>
          <icosahedronGeometry args={[ERP_NODE.size, 1]} />
          <meshStandardMaterial
            color="#0A2A52"
            emissive="#38BDF8"
            emissiveIntensity={selected ? 1.6 : 1.0}
            roughness={0.25}
            metalness={0.7}
            flatShading
          />
        </mesh>

        {/* Inner bright core */}
        <mesh scale={0.55}>
          <icosahedronGeometry args={[ERP_NODE.size, 0]} />
          <meshBasicMaterial color="#BAE6FD" />
        </mesh>

        {/* Outer wireframe shell */}
        <mesh ref={wireRef} scale={1.28}>
          <icosahedronGeometry args={[ERP_NODE.size, 1]} />
          <meshBasicMaterial
            color="#38BDF8"
            wireframe
            transparent
            opacity={selected ? 0.5 : 0.28}
          />
        </mesh>

        {/* Orbital rings around ERP */}
        <mesh ref={ringARef} rotation={[Math.PI / 2.4, 0, 0]}>
          <torusGeometry args={[ERP_NODE.size * 1.75, 0.015, 8, 128]} />
          <meshBasicMaterial color="#38BDF8" transparent opacity={0.5} />
        </mesh>
        <mesh ref={ringBRef}>
          <torusGeometry args={[ERP_NODE.size * 2.05, 0.012, 8, 128]} />
          <meshBasicMaterial color="#22D3EE" transparent opacity={0.35} />
        </mesh>
      </group>

      <Html
        position={[0, -2.9, 0]}
        center
        distanceFactor={11}
        zIndexRange={[15, 0]}
        className="pointer-events-none select-none"
      >
        <div className="flex flex-col items-center whitespace-nowrap">
          <div
            className={`font-display text-[13px] font-semibold tracking-[0.22em] uppercase transition-all duration-300 ${
              selected ? "text-cyan-200 text-glow" : "text-slate-200/90"
            }`}
          >
            SIG Enterprise ERP
          </div>
          <div className="mt-1 text-[9px] font-medium tracking-[0.3em] uppercase text-cyan-400/60">
            PT Surya Inti Gas · Core System
          </div>
        </div>
      </Html>
    </group>
  );
}
