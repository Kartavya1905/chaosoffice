import type { AgentRole } from "@/types/domain";

/**
 * The floor plan, in metres. The entrance is at +z and the operations wall at
 * -z. Everything that must agree on positions (geometry, collisions, targeting,
 * the map and the camera) reads it from here.
 */
export const OFFICE = { halfWidth: 11, front: 11, back: -15, height: 3.6 };
export const CUBICLE = { halfWidth: 3.5, depth: 6, wallZ: -2.9, wallHeight: 3 };
export const CORRIDOR_HALF = 3.9;
export const EYE_HEIGHT = 1.65;

export interface Department {
  role: AgentRole;
  /** Centre of the cubicle. */
  x: number;
  z: number;
  /** -1 on the left of the corridor, 1 on the right. */
  side: -1 | 1;
  accent: string;
}

export const DEPARTMENTS: Record<AgentRole, Department> = {
  inventory: { role: "inventory", x: -7.4, z: 1.4, side: -1, accent: "#f2a93b" },
  procurement: { role: "procurement", x: 7.4, z: 1.4, side: 1, accent: "#4a9df0" },
  operations: { role: "operations", x: -7.4, z: -4.6, side: -1, accent: "#f26b3a" },
  finance: { role: "finance", x: 7.4, z: -4.6, side: 1, accent: "#3fbf82" },
  verification: { role: "verification", x: -7.4, z: -10.6, side: -1, accent: "#a67af0" },
};
export const DEPARTMENT_LIST = Object.values(DEPARTMENTS);

export const MEETING = { x: 7.4, z: -10.6 };
/** The directory stands beside the way in, clear of the view of the first agent. */
export const DIRECTORY = { x: 5.3, z: 5.0 };
export const MANAGER = { x: 0, z: -8.4 };
/** Where each agent's chair stands, relative to its cubicle. */
export const SEAT_Z = -0.42;

export type TargetId = AgentRole | "manager" | "business" | "directory" | "benchmark";

export const TARGET_NAMES: Record<TargetId, { name: string; prompt: string }> = {
  inventory: { name: "Inventory Agent", prompt: "Inspect Inventory Agent" },
  procurement: { name: "Procurement Agent", prompt: "Inspect Procurement Agent" },
  finance: { name: "Finance Agent", prompt: "Inspect Finance Agent" },
  operations: { name: "Operations Agent", prompt: "Inspect Operations Agent" },
  verification: { name: "Verification Agent", prompt: "Inspect Verification Agent" },
  manager: { name: "Manager station", prompt: "Break the business" },
  business: { name: "Operations wall", prompt: "Read the shop records" },
  directory: { name: "Office directory", prompt: "Open the map" },
  benchmark: { name: "Benchmark screen", prompt: "Compare the approaches" },
};

export interface Box {
  min: [number, number, number];
  max: [number, number, number];
}
export interface Obstacle extends Box {
  /** Glass stops people but not sight. */
  glass?: boolean;
  /** Furniture that belongs to a target never hides it. */
  owner?: TargetId;
}
export interface Target extends Box {
  id: TargetId;
}

const around = (x: number, y: number, z: number, w: number, h: number, d: number): Box => ({
  min: [x - w / 2, y - h / 2, z - d / 2],
  max: [x + w / 2, y + h / 2, z + d / 2],
});
const standing = (x: number, z: number, w: number, d: number, h: number) => around(x, h / 2, z, w, h, d);

function cubicleObstacles({ role, x, z, side }: Department): Obstacle[] {
  return [
    { ...standing(x, z + CUBICLE.wallZ, 7, 0.16, CUBICLE.wallHeight) },
    { ...standing(side * CORRIDOR_HALF, z - 1.85, 0.08, 2.1, 2.3), glass: true },
    { ...standing(x, z + 0.42, 2.7, 0.85, 0.76), owner: role },
    { ...standing(x, z + SEAT_Z, 0.8, 0.8, 1.45), owner: role },
    // Storage along the outer wall.
    { ...standing(x + side * 3.2, z, 0.7, 4.4, role === "inventory" ? 2.3 : 0.9) },
  ];
}

const wall = (x: number, z: number, w: number, d: number): Obstacle => standing(x, z, w, d, OFFICE.height);

export const OBSTACLES: Obstacle[] = [
  wall(0, OFFICE.front + 0.1, 24, 0.2),
  wall(0, OFFICE.back - 0.1, 24, 0.2),
  wall(-OFFICE.halfWidth - 0.1, -2, 0.2, 27),
  wall(OFFICE.halfWidth + 0.1, -2, 0.2, 27),
  // Brand wall and glass screen between reception and the first cubicles.
  wall(-7.45, 4.4, 7.1, 0.18),
  { ...wall(7.45, 4.4, 7.1, 0.1), glass: true },
  ...DEPARTMENT_LIST.flatMap(cubicleObstacles),
  // Reception.
  { ...standing(-6.6, 7.1, 3.4, 0.9, 1.1) },
  { ...standing(DIRECTORY.x, DIRECTORY.z, 0.9, 0.3, 1.9), owner: "directory" },
  { ...standing(9.9, 7.6, 1.0, 2.6, 0.8) },
  { ...standing(7.9, 7.6, 0.9, 1.3, 0.42) },
  // Plants.
  ...([[-10.3, 10.3], [10.3, 10.3], [-3.3, 5.0], [10.3, 5.1], [-4.35, -14.3], [4.35, -14.3]] as const).map(([x, z]) => standing(x, z, 0.6, 0.6, 1.3)),
  // Manager station.
  { ...standing(MANAGER.x, MANAGER.z, 3.5, 0.9, 1.02), owner: "manager" },
  // Meeting room.
  { ...standing(MEETING.x, MEETING.z + CUBICLE.wallZ, 7, 0.16, CUBICLE.wallHeight) },
  { ...standing(CORRIDOR_HALF, MEETING.z - 1.85, 0.08, 2.1, 2.3), glass: true },
  { ...standing(MEETING.x, MEETING.z + 0.4, 4.0, 2.5, 0.76) },
];

export const TARGETS: Target[] = [
  ...DEPARTMENT_LIST.flatMap(({ role, x, z, side }): Target[] => [
    { id: role, ...around(x, 0.95, z + SEAT_Z, 0.95, 1.7, 0.9) },
    { id: role, ...around(x, 1.0, z + 0.4, 2.7, 0.95, 0.9) },
    { id: role, ...around(x - side * 1.4, 1.6, z + CUBICLE.wallZ + 0.14, 4.2, 2.6, 0.14) },
  ]),
  { id: "manager", ...around(MANAGER.x, 0.85, MANAGER.z, 3.6, 1.4, 1.1) },
  { id: "business", ...around(0, 2, OFFICE.back + 0.1, 6.6, 2.9, 0.2) },
  { id: "directory", ...around(DIRECTORY.x, 1, DIRECTORY.z, 1, 2, 0.4) },
  { id: "benchmark", ...around(MEETING.x, 1.75, MEETING.z + CUBICLE.wallZ + 0.14, 4.2, 2, 0.14) },
];

/** How far away each target can be used from. */
export const REACH: Record<TargetId, number> = {
  inventory: 4.8,
  procurement: 4.8,
  finance: 4.8,
  operations: 4.8,
  verification: 4.8,
  manager: 3.6,
  business: 7,
  directory: 3.6,
  benchmark: 5.5,
};

export interface Pose {
  x: number;
  z: number;
  /** Radians, 0 looks toward -z, positive turns left. */
  yaw: number;
  pitch: number;
}

const facing = (x: number, z: number, tx: number, ty: number, tz: number): Pose => ({
  x,
  z,
  yaw: Math.atan2(x - tx, z - tz),
  pitch: Math.atan2(ty - EYE_HEIGHT, Math.hypot(tx - x, tz - z)),
});

/** The way in: the name straight ahead, the whole corridor behind it, and the first agent at work on the right. */
export const SPAWN: Pose = facing(-1.35, 10.4, -1.05, 1.62, 0);

/** Where to stand for a good view of each place. */
export const VIEWPOINTS: Record<TargetId, Pose> = {
  ...(Object.fromEntries(
    DEPARTMENT_LIST.map(({ role, x, z, side }) => [role, facing(x - side * 2.4, z + 1.0, x - side * 0.2, 1.36, z - 2.4)]),
  ) as Record<AgentRole, Pose>),
  manager: facing(0, -6.1, 0, 1.35, -9.5),
  business: facing(0, -10.2, 0, 1.9, OFFICE.back),
  directory: facing(DIRECTORY.x - 0.5, DIRECTORY.z + 2.1, DIRECTORY.x, 1.3, DIRECTORY.z),
  benchmark: facing(MEETING.x - 2.7, MEETING.z + 2.3, MEETING.x - 0.3, 1.6, MEETING.z - 2.9),
};
