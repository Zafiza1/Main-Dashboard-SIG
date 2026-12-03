import {
  Box,
  Boxes,
  Container,
  Cpu,
  type LucideIcon,
} from "lucide-react";

export type NodeShape =
  | "box"
  | "icosahedron"
  | "octahedron"
  | "cylinder"
  | "capsule"
  | "sphere"
  | "dodecahedron"
  | "tetrahedron"
  | "torus";

export interface SystemNode {
  id: string;
  name: string;
  shortName: string;
  description: string;
  category: string;
  icon: LucideIcon;
  color: string;
  shape: NodeShape;
  size: number;
  status: string;
  orbitRadius: number;
  orbitSquash: number;
  orbitSpeed: number;
  orbitInclination: number;
  orbitRotation: number;
  initialAngle: number;
}

export const ERP_NODE: SystemNode = {
  id: "erp",
  name: "SIG Enterprise ERP",
  shortName: "SIG ERP",
  description:
    "Core enterprise resource planning system developed in-house by PT Surya Inti Gas, powering finance, procurement, sales, and operations.",
  category: "Core System",
  icon: Cpu,
  color: "#38BDF8",
  shape: "icosahedron",
  size: 1.35,
  status: "Operational",
  orbitRadius: 0,
  orbitSquash: 1,
  orbitSpeed: 0,
  orbitInclination: 0,
  orbitRotation: 0,
  initialAngle: 0,
};

export const SYSTEMS: SystemNode[] = [
  {
    id: "wms",
    name: "Warehouse System",
    shortName: "Warehouse",
    description:
      "Manage warehouse operations, inventory movements, storage locations, and stock monitoring.",
    category: "Operations",
    icon: Box,
    color: "#38BDF8",
    shape: "box",
    size: 0.46,
    status: "Available",
    orbitRadius: 5.4,
    orbitSquash: 0.6,
    orbitSpeed: 0.1,
    orbitInclination: 0.35,
    orbitRotation: 0.3,
    initialAngle: 0.4,
  },
  {
    id: "asset",
    name: "Asset Tracker",
    shortName: "Asset Tracker",
    description:
      "Track company assets, equipment locations, custody, and lifecycle status in real time.",
    category: "Asset",
    icon: Boxes,
    color: "#34D399",
    shape: "icosahedron",
    size: 0.48,
    status: "Available",
    orbitRadius: 7.6,
    orbitSquash: 0.62,
    orbitSpeed: -0.085,
    orbitInclination: -0.42,
    orbitRotation: 2.4,
    initialAngle: 2.6,
  },
  {
    id: "distribution",
    name: "Distribution Management System",
    shortName: "Distribution",
    description:
      "Plan and monitor product distribution, delivery routes, distributor networks, and order fulfillment.",
    category: "Logistics",
    icon: Container,
    color: "#A78BFA",
    shape: "capsule",
    size: 0.46,
    status: "Available",
    orbitRadius: 9.8,
    orbitSquash: 0.56,
    orbitSpeed: 0.07,
    orbitInclination: 0.48,
    orbitRotation: 4.4,
    initialAngle: 4.6,
  },
];

export function findNode(id: string | null): SystemNode | null {
  if (!id) return null;
  if (id === ERP_NODE.id) return ERP_NODE;
  return SYSTEMS.find((s) => s.id === id) ?? null;
}
