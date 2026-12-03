import * as THREE from "three";
import type { SystemNode } from "../../data/systems";

const _v = new THREE.Vector3();

/**
 * Position on the node's inclined elliptical orbit at a given time.
 * The ellipse lives in the XZ plane, is tilted around the X axis by
 * `orbitInclination`, then spun around the Y axis by `orbitRotation`.
 */
export function orbitPositionAt(
  node: SystemNode,
  angle: number,
  out: THREE.Vector3 = _v
): THREE.Vector3 {
  const rx = node.orbitRadius;
  const rz = node.orbitRadius * node.orbitSquash;
  const x = Math.cos(angle) * rx;
  const z = Math.sin(angle) * rz;

  // Tilt the ellipse out of the horizontal plane (rotation about X).
  const ci = Math.cos(node.orbitInclination);
  const si = Math.sin(node.orbitInclination);
  const y = -z * si;
  const z1 = z * ci;

  // Spin the orbit plane around Y for compositional variety.
  const ca = Math.cos(node.orbitRotation);
  const sa = Math.sin(node.orbitRotation);
  out.set(x * ca + z1 * sa, y, -x * sa + z1 * ca);
  return out;
}

export function orbitPosition(
  node: SystemNode,
  elapsed: number,
  out: THREE.Vector3 = _v
): THREE.Vector3 {
  return orbitPositionAt(node, node.initialAngle + elapsed * node.orbitSpeed, out);
}

/** Sample points for the dashed orbit ring of a node. */
export function orbitRingPoints(
  node: SystemNode,
  segments = 180
): [number, number, number][] {
  const pts: [number, number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const p = orbitPositionAt(node, (i / segments) * Math.PI * 2);
    pts.push([p.x, p.y, p.z]);
  }
  return pts;
}
