import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Stars, Sparkles } from "@react-three/drei";
import { ERP_NODE, SYSTEMS } from "../../data/systems";
import CentralERP from "./CentralERP";
import OrbitRing from "./OrbitRing";
import OrbitingSystem from "./OrbitingSystem";

interface Props {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export default function UniverseScene({ selectedId, onSelect }: Props) {
  return (
    <Canvas
      camera={{ position: [0, 5.2, 17.5], fov: 42, near: 0.1, far: 200 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true }}
      style={{ background: "transparent" }}
      onPointerMissed={() => onSelect(null)}
    >
      <Suspense fallback={null}>
        <ambientLight intensity={0.35} color="#93C5FD" />
        <directionalLight position={[6, 10, 6]} intensity={0.7} color="#BFDBFE" />
        <directionalLight position={[-8, -4, -6]} intensity={0.25} color="#38BDF8" />

        <Stars radius={90} depth={50} count={2200} factor={3.2} saturation={0} fade speed={0.4} />
        <Sparkles
          count={90}
          scale={[34, 18, 34]}
          size={1.6}
          speed={0.25}
          opacity={0.45}
          color="#38BDF8"
        />

        <CentralERP
          selected={selectedId === ERP_NODE.id}
          onSelect={(id) => onSelect(id)}
        />

        {SYSTEMS.map((node) => (
          <group key={node.id}>
            <OrbitRing node={node} />
            <OrbitingSystem
              node={node}
              selected={selectedId === node.id}
              onSelect={(id) => onSelect(id)}
            />
          </group>
        ))}

        <OrbitControls
          makeDefault
          enablePan={false}
          enableDamping
          dampingFactor={0.06}
          rotateSpeed={0.55}
          zoomSpeed={0.8}
          minDistance={8}
          maxDistance={30}
          autoRotate
          autoRotateSpeed={0.35}
          target={[0, 0, 0]}
        />
      </Suspense>
    </Canvas>
  );
}
