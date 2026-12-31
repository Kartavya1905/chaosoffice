"use client";

import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { findTarget, RUN_SPEED, WALK_SPEED, walk } from "@/lib/immersive/movement";
import { EYE_HEIGHT, OBSTACLES, REACH, TARGETS, VIEWPOINTS, type TargetId } from "@/lib/immersive/office-config";
import type { Settings } from "@/lib/immersive/settings";
import type { AgentRole } from "@/types/domain";
import type { Player } from "./player";

/** Movement held down right now, from the keyboard or the on-screen pad. */
export interface Held {
  forward: number;
  right: number;
  run: boolean;
}

const KEYS: Record<string, [axis: "forward" | "right", amount: number]> = {
  KeyW: ["forward", 1],
  ArrowUp: ["forward", 1],
  KeyS: ["forward", -1],
  ArrowDown: ["forward", -1],
  KeyD: ["right", 1],
  KeyA: ["right", -1],
};
const TURNS: Record<string, number> = { ArrowLeft: 1, ArrowRight: -1 };
const OVERVIEW_TARGET = new THREE.Vector3(0, 0, -1.2);
const OVERVIEW_FROM = new THREE.Vector3(0, 19.6, 12);
const MOVE_SECONDS = 1.1;

interface Props {
  overview: boolean;
  /** Watch the agent that is working, until the visitor takes over. */
  follow: AgentRole | null;
  onFollowEnd: () => void;
  player: Player;
  pad: React.RefObject<{ forward: number; right: number }>;
  /** False while a panel is open. */
  active: boolean;
  settings: Settings;
  /** Changes when the visitor is sent somewhere, so the camera glides there. */
  journey: number;
  onTarget: (id: TargetId | null) => void;
  onUse: (id: TargetId) => void;
  onLock: (locked: boolean) => void;
}

export function CameraRig({ overview, follow, onFollowEnd, player, pad, active, settings, journey, onTarget, onUse, onLock }: Props) {
  const { camera, gl, size } = useThree();
  const keys = useRef(new Set<string>());
  const target = useRef<TargetId | null>(null);
  const trip = useRef({ time: MOVE_SECONDS, from: new THREE.Vector3(), turn: new THREE.Quaternion(), overview: null as boolean | null });
  const spare = useRef({ dir: new THREE.Vector3(), euler: new THREE.Euler(0, 0, 0, "YXZ"), quat: new THREE.Quaternion(), pos: new THREE.Vector3(), look: new THREE.Matrix4(), checked: 0, stride: 0 });
  const live = useRef({ active, settings, onUse, onFollowEnd, follow });
  useEffect(() => {
    live.current = { active, settings, onUse, onFollowEnd, follow };
  });

  // Going up to the overview or back down is a glide. Going from desk to desk is
  // a cut, because a glide would pass through walls and screens.
  useEffect(() => {
    const t = trip.current;
    t.from.copy(camera.position);
    t.turn.copy(camera.quaternion);
    t.time = t.overview !== null && t.overview !== overview && !live.current.settings.reducedMotion ? 0 : MOVE_SECONDS;
    t.overview = overview;
  }, [overview, journey, follow, camera]);

  useEffect(() => {
    if (!active) {
      keys.current.clear();
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }, [active]);

  useEffect(() => {
    const element = gl.domElement;
    const held = keys.current;
    const typing = (event: KeyboardEvent) => event.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName);
    const down = (event: KeyboardEvent) => {
      if (!live.current.active || overview || typing(event) || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.code === "KeyE" && target.current && !event.repeat) live.current.onUse(target.current);
      if (!(event.code in KEYS) && !(event.code in TURNS) && !event.code.startsWith("Shift")) return;
      if (event.code.startsWith("Arrow")) event.preventDefault();
      if (live.current.follow) live.current.onFollowEnd();
      held.add(event.code);
    };
    const up = (event: KeyboardEvent) => held.delete(event.code);
    const release = () => held.clear();

    let drag: { id: number; x: number; y: number; moved: number } | null = null;
    const turn = (dx: number, dy: number, scale: number) => {
      const amount = 0.0021 * scale * live.current.settings.sensitivity;
      player.look(dx * amount, dy * amount);
    };
    const press = (event: PointerEvent) => {
      if (overview || !live.current.active) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: 0 };
    };
    const move = (event: PointerEvent) => {
      if (overview || !live.current.active) return;
      if (document.pointerLockElement === element) {
        if (live.current.follow) live.current.onFollowEnd();
        turn(event.movementX, event.movementY, 1);
      } else if (drag?.id === event.pointerId) {
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        drag = { ...drag, x: event.clientX, y: event.clientY, moved: drag.moved + Math.abs(dx) + Math.abs(dy) };
        if (drag.moved > 6 && live.current.follow) live.current.onFollowEnd();
        // Dragging pulls the view along, like a photo.
        turn(-dx, -dy, 1.7);
      }
    };
    const lift = (event: PointerEvent) => {
      const tap = drag && drag.id === event.pointerId && drag.moved < 6;
      drag = null;
      if (!tap || overview || !live.current.active) return;
      if (document.pointerLockElement === element) {
        if (target.current) live.current.onUse(target.current);
        return;
      }
      // Without pointer lock a click means the thing under the pointer.
      const box = element.getBoundingClientRect();
      const point = new THREE.Vector3(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2, 0.5);
      point.unproject(camera).sub(camera.position).normalize();
      const hit = findTarget(camera.position.toArray(), point.toArray(), TARGETS, OBSTACLES, REACH);
      if (hit) live.current.onUse(hit);
      else if (event.pointerType === "mouse") void Promise.resolve(element.requestPointerLock()).catch(() => {});
    };
    const lock = () => onLock(document.pointerLockElement === element);

    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", release);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", lift);
    window.addEventListener("pointercancel", release);
    element.addEventListener("pointerdown", press);
    document.addEventListener("pointerlockchange", lock);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", release);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", lift);
      window.removeEventListener("pointercancel", release);
      element.removeEventListener("pointerdown", press);
      document.removeEventListener("pointerlockchange", lock);
      held.clear();
      if (document.pointerLockElement === element) document.exitPointerLock();
      onLock(false);
    };
  }, [camera, gl, onLock, overview, player]);

  useFrame(({ clock }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    const s = spare.current;
    const t = trip.current;
    const moving = t.time < MOVE_SECONDS;

    if (overview) {
      if (moving) {
        t.time += delta;
        const k = smooth(t.time / MOVE_SECONDS);
        overviewPose(s.pos, size.width / size.height);
        s.look.lookAt(s.pos, OVERVIEW_TARGET, camera.up);
        s.quat.setFromRotationMatrix(s.look);
        camera.position.lerpVectors(t.from, s.pos, k);
        camera.quaternion.slerpQuaternions(t.turn, s.quat, k);
      }
      if (target.current) {
        target.current = null;
        onTarget(null);
      }
      return;
    }

    if (live.current.active && !follow) {
      let forward = pad.current.forward;
      let right = pad.current.right;
      let turning = 0;
      for (const key of keys.current) {
        const move = KEYS[key];
        if (move) {
          if (move[0] === "forward") forward += move[1];
          else right += move[1];
        }
        turning += TURNS[key] ?? 0;
      }
      if (turning) player.look(-turning * delta * 1.9, 0);
      const length = Math.hypot(forward, right);
      if (length > 0.01) {
        const running = keys.current.has("ShiftLeft") || keys.current.has("ShiftRight");
        const step = ((running ? RUN_SPEED : WALK_SPEED) * delta * Math.min(1, length)) / length;
        const sin = Math.sin(player.yaw);
        const cos = Math.cos(player.yaw);
        const next = walk(player.x, player.z, (-sin * forward + cos * right) * step, (-cos * forward - sin * right) * step, OBSTACLES);
        s.stride += Math.hypot(next.x - player.x, next.z - player.z);
        player.x = next.x;
        player.z = next.z;
      }
    }

    const pose = follow ? VIEWPOINTS[follow] : player;
    s.euler.set(pose.pitch, pose.yaw, 0);
    s.quat.setFromEuler(s.euler);
    s.pos.set(pose.x, EYE_HEIGHT, pose.z);
    if (settings.headBob && !settings.reducedMotion) s.pos.y += Math.sin(s.stride * 4.2) * 0.016;
    if (moving) {
      t.time += delta;
      const k = smooth(t.time / MOVE_SECONDS);
      camera.position.lerpVectors(t.from, s.pos, k);
      camera.quaternion.slerpQuaternions(t.turn, s.quat, k);
    } else {
      camera.position.copy(s.pos);
      camera.quaternion.copy(s.quat);
    }

    // Ten checks a second are plenty to know what someone is looking at.
    if (clock.elapsedTime - s.checked > 0.1) {
      s.checked = clock.elapsedTime;
      camera.getWorldDirection(s.dir);
      const found = moving || follow ? null : findTarget(camera.position.toArray(), s.dir.toArray(), TARGETS, OBSTACLES, REACH);
      if (found !== target.current) {
        target.current = found;
        onTarget(found);
      }
    }
  });

  return overview ? <OverviewControls still={settings.reducedMotion} /> : null;
}

const smooth = (k: number) => {
  const c = Math.min(1, k);
  return c * c * (3 - 2 * c);
};

function overviewPose(out: THREE.Vector3, aspect: number) {
  // Narrow windows need to stand further back to fit the whole floor.
  return out.copy(OVERVIEW_FROM).sub(OVERVIEW_TARGET).multiplyScalar(Math.max(1, 1.35 / aspect)).add(OVERVIEW_TARGET);
}

/** Orbiting starts once the glide has arrived, so the two never fight. */
function OverviewControls({ still }: { still: boolean }) {
  const { camera, size } = useThree();
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const waited = useRef(still ? MOVE_SECONDS : 0);
  useFrame((_, delta) => {
    if (!controls.current || controls.current.enabled) return;
    waited.current += Math.min(delta, 0.1);
    if (waited.current < MOVE_SECONDS + 0.05) return;
    overviewPose(camera.position, size.width / size.height);
    controls.current.target.copy(OVERVIEW_TARGET);
    controls.current.enabled = true;
    controls.current.update();
  });
  return (
    <OrbitControls
      ref={controls}
      enabled={false}
      enableDamping={false}
      enablePan={false}
      minDistance={12}
      maxDistance={46}
      minPolarAngle={0.15}
      maxPolarAngle={1.15}
      target={OVERVIEW_TARGET}
    />
  );
}

