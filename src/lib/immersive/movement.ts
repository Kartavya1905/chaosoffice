import type { Box, Obstacle, Target, TargetId } from "./office-config";

export const WALK_SPEED = 2.9;
export const RUN_SPEED = 5.2;
const BODY = 0.3;
const MAX_STEP = 0.15;

const blocked = (x: number, z: number, obstacles: readonly Obstacle[]) =>
  obstacles.some((o) => x > o.min[0] - BODY && x < o.max[0] + BODY && z > o.min[2] - BODY && z < o.max[2] + BODY);

/**
 * Moves a person across the floor. Each axis is tried on its own, so walking
 * into a wall at an angle slides along it. Long moves are split up, so a slow
 * frame cannot carry anyone through a wall.
 */
export function walk(x: number, z: number, dx: number, dz: number, obstacles: readonly Obstacle[]) {
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / MAX_STEP));
  for (let i = 0; i < steps; i += 1) {
    if (!blocked(x + dx / steps, z, obstacles)) x += dx / steps;
    if (!blocked(x, z + dz / steps, obstacles)) z += dz / steps;
  }
  return { x, z };
}

type Vec = readonly [number, number, number];

/** Distance along the ray to the box, or null if it misses. */
export function rayBox(origin: Vec, dir: Vec, box: Box): number | null {
  let near = 0;
  let far = Infinity;
  for (let i = 0; i < 3; i += 1) {
    if (Math.abs(dir[i]) < 1e-9) {
      if (origin[i] < box.min[i] || origin[i] > box.max[i]) return null;
      continue;
    }
    const a = (box.min[i] - origin[i]) / dir[i];
    const b = (box.max[i] - origin[i]) / dir[i];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return null;
  }
  return near;
}

/** What the person is looking at, if it is close enough and nothing solid is in the way. */
export function findTarget(
  origin: Vec,
  dir: Vec,
  targets: readonly Target[],
  obstacles: readonly Obstacle[],
  reach: Record<TargetId, number>,
): TargetId | null {
  let best: { id: TargetId; distance: number } | null = null;
  for (const target of targets) {
    const distance = rayBox(origin, dir, target);
    if (distance !== null && distance <= reach[target.id] && (!best || distance < best.distance)) best = { id: target.id, distance };
  }
  if (!best) return null;
  const { id, distance } = best;
  const hidden = obstacles.some((o) => {
    if (o.glass || o.owner === id) return false;
    const d = rayBox(origin, dir, o);
    return d !== null && d < distance - 0.05;
  });
  return hidden ? null : id;
}
