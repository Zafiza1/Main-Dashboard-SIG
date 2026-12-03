import { useMemo } from "react";
import { Line } from "@react-three/drei";
import type { SystemNode } from "../../data/systems";
import { orbitRingPoints } from "./orbitMath";

interface Props {
  node: SystemNode;
}

/** Dashed elliptical orbit path for a system. */
export default function OrbitRing({ node }: Props) {
  const points = useMemo(() => orbitRingPoints(node), [node]);

  return (
    <Line
      points={points}
      color={node.color}
      transparent
      opacity={0.16}
      dashed
      dashSize={0.32}
      gapSize={0.22}
      lineWidth={1}
    />
  );
}
