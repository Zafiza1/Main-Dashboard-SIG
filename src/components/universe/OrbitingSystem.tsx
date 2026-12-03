import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import type { SystemNode } from "../../data/systems";
import { orbitPosition } from "./orbitMath";

interface Props {
  node: SystemNode;
  selected: boolean;
  onSelect: (id: string) => void;
}

function NodeGeometry({ node }: { node: SystemNode }) {
  const s = node.size;
  switch (node.shape) {
    case "box":
      return <boxGeometry args={[s * 1.5, s * 1.5, s * 1.5]} />;
    case "octahedron":
      return <octahedronGeometry args={[s, 0]} />;
    case "cylinder":
      return <cylinderGeometry args={[s * 0.72, s * 0.72, s * 2.1, 6]} />;
    case "capsule":
      return <capsuleGeometry args={[s * 0.55, s * 1.1, 4, 12]} />;
    case "sphere":
      return <sphereGeometry args={[s * 0.95, 24, 24]} />;
    case "dodecahedron":
      return <dodecahedronGeometry args={[s, 0]} />;
    case "tetrahedron":
      return <tetrahedronGeometry args={[s, 0]} />;
    case "torus":
      return <torusGeometry args={[s * 0.85, s * 0.3, 8, 28]} />;
    case "icosahedron":
    default:
      return <icosahedronGeometry args={[s, 0]} />;
  }
}

export default function OrbitingSystem({ node, selected, onSelect }: Props) {
  const innerRef = useRef<THREE.Group>(null!);
  const shellRef = useRef<THREE.Mesh>(null!);
  const linkRef = useRef<THREE.LineSegments>(null!);
  const [hovered, setHovered] = useState(false);
  const active = hovered || selected;

  const linkGeometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(6), 3)
    );
    return g;
  }, []);

  useEffect(() => () => linkGeometry.dispose(), [linkGeometry]);

  useFrame((state, delta) => {
    const pos = orbitPosition(node, state.clock.elapsedTime);
    innerRef.current.position.copy(pos);

    const target = active ? 1.32 : 1;
    const s = THREE.MathUtils.damp(
      innerRef.current.scale.x,
      target,
      10,
      delta
    );
    innerRef.current.scale.setScalar(s);

    shellRef.current.rotation.x += delta * 0.9;
    shellRef.current.rotation.y -= delta * 0.6;

    // Dashed connection line from ERP core to this node.
    const attr = linkGeometry.getAttribute("position") as THREE.BufferAttribute;
    attr.setXYZ(0, 0, 0, 0);
    attr.setXYZ(1, pos.x, pos.y, pos.z);
    attr.needsUpdate = true;
    linkRef.current.computeLineDistances();
  });

  return (
    <group>
      {/* Connection to ERP */}
      <lineSegments ref={linkRef} geometry={linkGeometry}>
        <lineDashedMaterial
          color={node.color}
          dashSize={0.28}
          gapSize={0.2}
          transparent
          opacity={active ? 0.55 : 0.22}
        />
      </lineSegments>

      <group
        ref={innerRef}
        onClick={(e) => {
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
        <mesh>
          <NodeGeometry node={node} />
          <meshStandardMaterial
            color="#0B1E3D"
            emissive={node.color}
            emissiveIntensity={active ? 1.5 : 0.85}
            roughness={0.3}
            metalness={0.65}
            flatShading
          />
        </mesh>

        {/* Wireframe shell */}
        <mesh ref={shellRef} scale={1.4}>
          <icosahedronGeometry args={[node.size * 0.95, 0]} />
          <meshBasicMaterial
            color={node.color}
            wireframe
            transparent
            opacity={active ? 0.6 : 0.22}
          />
        </mesh>

        {/* Bright core glint */}
        <mesh scale={0.4}>
          <sphereGeometry args={[node.size * 0.9, 12, 12]} />
          <meshBasicMaterial color={node.color} transparent opacity={0.85} />
        </mesh>

        <Html
          position={[0, node.size + 0.85, 0]}
          center
          distanceFactor={10}
          zIndexRange={[15, 0]}
          className="pointer-events-none select-none"
        >
          <div className="flex flex-col items-center whitespace-nowrap text-center">
            <div
              className={`font-display text-[11px] font-medium tracking-[0.18em] uppercase transition-all duration-300 ${
                active ? "text-white" : "text-slate-300/70"
              }`}
              style={active ? { textShadow: `0 0 14px ${node.color}` } : undefined}
            >
              {active ? node.name : node.shortName}
            </div>
            <div
              className={`mt-0.5 text-[8px] font-medium tracking-[0.28em] uppercase transition-opacity duration-300 ${
                active ? "opacity-80" : "opacity-0"
              }`}
              style={{ color: node.color }}
            >
              {node.category}
            </div>
          </div>
        </Html>
      </group>
    </group>
  );
}
