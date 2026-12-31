"use client";

import { useFrame } from "@react-three/fiber";
import { memo, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { DEPARTMENTS, SEAT_Z } from "@/lib/immersive/office-config";
import { isBusy, type AgentStatus, type AgentVisual } from "@/lib/immersive/state-adapter";
import type { AgentRole } from "@/types/domain";
import type { Player } from "./player";

const SHELL: Record<AgentRole, string> = {
  inventory: "#f1e6d2",
  procurement: "#f3f5f7",
  finance: "#dfeae3",
  operations: "#56616e",
  verification: "#ebe4f5",
};
const COAT: Record<AgentRole, string> = {
  inventory: "#c98420",
  procurement: "#2b5f9e",
  finance: "#23684a",
  operations: "#39434f",
  verification: "#efecf4",
};

/** Typing carries on this long after a tool event, so quick calls can be seen. */
const TYPING_SECONDS = 1.3;
const UPPER = 0.3;
const LOWER = 0.31;
const UP = new THREE.Vector3(0, 1, 0);

type Mood = "calm" | "focus" | "typing" | "talking" | "problem" | "pleased";

function moodOf(status: AgentStatus, typing: boolean): Mood {
  if (status === "error" || status === "failed") return "problem";
  if (status === "communicating") return "talking";
  if (typing && isBusy(status)) return "typing";
  if (status === "thinking") return "focus";
  if (isBusy(status)) return "typing";
  return status === "done" ? "pleased" : "calm";
}

const shapes = () => ({
  torso: new RoundedBoxGeometry(0.42, 0.48, 0.27, 4, 0.12),
  hips: new RoundedBoxGeometry(0.36, 0.2, 0.28, 3, 0.09),
  head: new RoundedBoxGeometry(0.34, 0.29, 0.29, 5, 0.115),
  face: new RoundedBoxGeometry(0.285, 0.2, 0.04, 4, 0.019),
  eye: new THREE.CapsuleGeometry(0.018, 0.026, 4, 10),
  smile: new THREE.TorusGeometry(0.034, 0.0065, 6, 14, Math.PI),
  joint: new THREE.SphereGeometry(0.056, 14, 10),
  upper: new THREE.CapsuleGeometry(0.05, UPPER - 0.08, 4, 12),
  lower: new THREE.CapsuleGeometry(0.041, LOWER - 0.08, 4, 12),
  palm: new RoundedBoxGeometry(0.07, 0.034, 0.085, 2, 0.015),
  finger: new THREE.CapsuleGeometry(0.0095, 0.038, 3, 6),
  thigh: new THREE.CapsuleGeometry(0.075, 0.3, 4, 12),
  shin: new THREE.CapsuleGeometry(0.057, 0.3, 4, 12),
  shoe: new RoundedBoxGeometry(0.11, 0.08, 0.23, 3, 0.035),
  disc: new THREE.CylinderGeometry(0.052, 0.052, 0.03, 20),
  tube: new THREE.CylinderGeometry(1, 1, 1, 10),
});

interface Arm {
  hand: THREE.Group;
  upper: THREE.Mesh;
  lower: THREE.Mesh;
  elbow: THREE.Mesh;
  shoulder: THREE.Mesh;
}

/** Places a two-part arm so that its hand rests exactly on a point. */
function reachFor(arm: Arm, from: THREE.Vector3, to: THREE.Vector3, side: number, spare: THREE.Vector3[]) {
  const [direction, bend, elbow, part] = spare;
  direction.subVectors(to, from);
  const distance = Math.min(direction.length(), UPPER + LOWER - 0.005);
  direction.normalize();
  const along = (UPPER * UPPER - LOWER * LOWER + distance * distance) / (2 * distance);
  const out = Math.sqrt(Math.max(0, UPPER * UPPER - along * along));
  bend.set(side * 0.75, -1, -0.35);
  bend.addScaledVector(direction, -bend.dot(direction)).normalize();
  elbow.copy(from).addScaledVector(direction, along).addScaledVector(bend, out);
  arm.shoulder.position.copy(from);
  arm.elbow.position.copy(elbow);
  arm.hand.position.copy(from).addScaledVector(direction, distance);
  part.subVectors(elbow, from).normalize();
  arm.upper.quaternion.setFromUnitVectors(UP, part);
  arm.upper.position.addVectors(from, elbow).multiplyScalar(0.5);
  part.subVectors(arm.hand.position, elbow).normalize();
  arm.lower.quaternion.setFromUnitVectors(UP, part);
  arm.lower.position.addVectors(arm.hand.position, elbow).multiplyScalar(0.5);
}

interface CharacterProps {
  agent: AgentVisual;
  player: Player;
  still: boolean;
}

/** React only revisits a character when something happened to it. Its movement runs in the frame loop. */
export const AgentCharacter = memo(Character, (a, b) => a.agent.seq === b.agent.seq && a.agent.status === b.agent.status && a.still === b.still);

function Character({ agent, player, still }: CharacterProps) {
  const { role } = agent;
  const { accent, x, z, side } = DEPARTMENTS[role];
  const g = useMemo(() => shapes(), []);
  const m = useMemo(() => {
    const plain = (color: string, roughness = 0.45, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
    return {
      shell: plain(SHELL[role], 0.35),
      coat: plain(COAT[role], 0.8),
      accent: plain(accent, 0.45),
      dark: plain("#131a23", 0.25),
      joint: plain("#6f7c89", 0.35, 0.7),
      trousers: plain("#2a3442", 0.9),
      eyes: new THREE.MeshBasicMaterial({ color: "#bdf0ff", toneMapped: false }),
    };
  }, [accent, role]);

  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const smile = useRef<THREE.Mesh>(null);
  const root = useRef<THREE.Group>(null);
  const arms = useRef<Record<"left" | "right", Partial<Arm>>>({ left: {}, right: {} });
  const motion = useRef({
    seq: agent.seq,
    typingUntil: 0,
    lean: 0,
    turn: 0,
    headYaw: 0,
    headPitch: 0,
    headRoll: 0,
    pleasedAt: -9,
    mood: "calm" as Mood,
    left: new THREE.Vector3(-0.13, 0.8, 0.5),
    right: new THREE.Vector3(0.13, 0.8, 0.5),
    goal: new THREE.Vector3(),
    from: new THREE.Vector3(),
    color: new THREE.Color("#bdf0ff"),
    spare: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
  });

  // A different rhythm for each person, so the room never moves in step.
  const phase = useMemo(() => role.length * 1.7 + x, [role, x]);

  useFrame(({ clock }, rawDelta) => {
    const s = motion.current;
    if (!body.current || !head.current || !eyes.current || !root.current) return;
    const delta = Math.min(rawDelta, 0.1);
    const now = clock.elapsedTime;
    const t = still ? phase : now + phase;
    if (agent.seq !== s.seq) {
      s.seq = agent.seq;
      s.typingUntil = now + TYPING_SECONDS;
    }
    const mood = moodOf(agent.status, now < s.typingUntil);
    if (mood !== s.mood) {
      if (mood === "pleased") s.pleasedAt = now;
      s.mood = mood;
    }
    const ease = 1 - Math.exp(-delta * 7);

    // Ambient life: breathing, a slow look around, and noticing a visitor nearby.
    let lean = 0.03 + Math.sin(t * 1.3) * 0.008;
    let turn = 0;
    let yaw = Math.sin(t * 0.31) * 0.22;
    let pitch = 0.06 + Math.sin(t * 0.47) * 0.04;
    let roll = 0;
    const dx = player.x - x;
    const dz = player.z - (z + SEAT_Z);
    const near = Math.hypot(dx, dz) < 4.6 && dz > -0.5;
    const visitor = THREE.MathUtils.clamp(Math.atan2(dx, dz), -1, 1);
    if (near && (mood === "calm" || mood === "pleased")) {
      turn = visitor * 0.4;
      yaw = visitor - turn;
      pitch = -0.08;
    }
    const left = s.goal.set(-0.15, 0.795, 0.47);
    switch (mood) {
      case "focus":
        lean = 0.13;
        yaw = Math.sin(t * 0.9) > 0 ? 0.42 : -0.42;
        pitch = 0.16;
        break;
      case "typing":
        lean = 0.1;
        yaw = Math.sin(t * 0.7) > -0.2 ? 0.3 : -0.35;
        pitch = 0.2;
        left.y += Math.max(0, Math.sin(t * 17)) * 0.022;
        left.x += Math.sin(t * 5.1) * 0.03;
        break;
      case "talking": {
        const to = agent.message ? DEPARTMENTS[agent.message.to] : null;
        const angle = to ? Math.atan2(to.x - x, to.z - z) : 0;
        turn = THREE.MathUtils.clamp(angle, -0.55, 0.55);
        yaw = THREE.MathUtils.clamp(angle - turn, -0.6, 0.6);
        pitch = -0.05;
        break;
      }
      case "problem":
        lean = -0.05;
        yaw = Math.sin(t * 2.2) * 0.16;
        pitch = 0.27;
        roll = 0.09;
        left.set(-0.24, 0.79, 0.4);
        break;
    }
    // Two nods when the work is done.
    const done = now - s.pleasedAt;
    if (!still && done < 1.6) pitch += Math.sin(done * 7.8) * 0.16;
    s.lean += (lean - s.lean) * ease;
    s.turn += (turn - s.turn) * ease;
    s.headYaw += (yaw - s.headYaw) * ease * 0.7;
    s.headPitch += (pitch - s.headPitch) * ease;
    s.headRoll += (roll - s.headRoll) * ease;
    root.current.rotation.y = s.turn;
    body.current.rotation.x = s.lean;
    head.current.rotation.set(s.headPitch - s.lean * 0.6, s.headYaw, s.headRoll);

    // Hands. The right one is worked out after the left, since both share `goal`.
    s.left.lerp(left, ease);
    const right = s.goal.set(0.15, 0.795, 0.47);
    if (mood === "typing") {
      const mouse = Math.sin(t * 0.8) > 0.55;
      if (mouse) right.set(0.33 + Math.sin(t * 3) * 0.015, 0.815, 0.5);
      else {
        right.y += Math.max(0, Math.sin(t * 17 + 2.4)) * 0.022;
        right.x += Math.sin(t * 4.3 + 1) * 0.03;
      }
    } else if (mood === "focus") right.set(0.07, 1.13, 0.27);
    else if (mood === "talking") right.set(0.3, 1.2 + Math.sin(t * 6) * 0.035, 0.36);
    else if (mood === "problem") right.set(0.17, 1.34, 0.2);
    s.right.lerp(right, ease);
    for (const [key, sign, hand] of [["left", -1, s.left], ["right", 1, s.right]] as const) {
      const arm = arms.current[key];
      if (!arm.hand || !arm.upper || !arm.lower || !arm.elbow || !arm.shoulder) continue;
      s.from.set(sign * 0.235, 0.56 + Math.cos(s.lean) * 0.47, Math.sin(s.lean) * 0.47);
      reachFor(arm as Arm, s.from, hand, sign, s.spare);
    }

    const blink = !still && Math.sin(t * 0.9) > 0.995 ? 0.1 : 1;
    const open = mood === "focus" ? 0.62 : mood === "problem" ? 0.45 : 1;
    eyes.current.scale.y += (blink * open - eyes.current.scale.y) * Math.min(1, delta * 18);
    s.color.set(mood === "problem" ? "#ff8a78" : mood === "pleased" ? "#9ff5c6" : isBusy(agent.status) ? "#ffe2a6" : "#bdf0ff");
    m.eyes.color.lerp(s.color, ease);
    if (smile.current) {
      smile.current.rotation.z = mood === "problem" ? 0 : Math.PI;
      // The mouth moves only while a recorded message is being handed over.
      smile.current.scale.y = mood === "talking" && !still ? 0.55 + Math.abs(Math.sin(t * 9)) * 0.9 : mood === "typing" || mood === "focus" ? 0.45 : 1;
    }
  });

  const armParts = (key: "left" | "right") => {
    const store = <K extends keyof Arm>(part: K) => (node: Arm[K] | null) => {
      arms.current[key][part] = node ?? undefined;
    };
    return (
      <>
        <mesh ref={store("shoulder")} geometry={g.joint} material={m.coat} scale={1.22} castShadow />
        <mesh ref={store("upper")} geometry={g.upper} material={m.coat} castShadow />
        <mesh ref={store("elbow")} geometry={g.joint} material={m.joint} scale={0.86} />
        <mesh ref={store("lower")} geometry={g.lower} material={m.shell} castShadow>
          {/* A cuff in the department's colour, just above the wrist. */}
          <mesh geometry={g.tube} material={m.accent} position={[0, LOWER / 2 - 0.055, 0]} scale={[0.0445, 0.026, 0.0445]} />
          {role === "inventory" && key === "left" && (
            <group position={[0, 0.02, 0.05]}>
              <mesh material={m.dark}>
                <boxGeometry args={[0.07, 0.12, 0.028]} />
              </mesh>
              <mesh material={m.eyes} position={[0, 0, 0.0155]}>
                <planeGeometry args={[0.052, 0.09]} />
              </mesh>
            </group>
          )}
        </mesh>
        <group ref={store("hand")}>
          <mesh geometry={g.palm} material={m.shell} castShadow />
          {[-0.024, 0, 0.024].map((fx) => (
            <mesh key={fx} geometry={g.finger} material={m.joint} position={[fx, -0.008, 0.055]} rotation={[1.35, 0, 0]} />
          ))}
          <mesh geometry={g.finger} material={m.joint} position={[key === "left" ? 0.042 : -0.042, -0.004, 0.012]} rotation={[1.2, 0, key === "left" ? -0.7 : 0.7]} />
        </group>
      </>
    );
  };

  return (
    <group position={[x, 0, z + SEAT_Z]}>
      {[-0.1, 0.1].map((lx) => (
        <group key={lx}>
          <mesh geometry={g.thigh} material={m.trousers} position={[lx, 0.55, 0.19]} rotation={[Math.PI / 2, 0, 0]} />
          <mesh geometry={g.shin} material={m.trousers} position={[lx, 0.31, 0.39]} rotation={[-0.08, 0, 0]} />
          <mesh geometry={g.shoe} material={m.dark} position={[lx, 0.075, 0.43]} />
        </group>
      ))}
      <group ref={root}>
        <mesh geometry={g.hips} material={m.trousers} position={[0, 0.56, 0]} />
        <group ref={body} position={[0, 0.56, 0]}>
          <mesh geometry={g.torso} material={m.coat} position={[0, 0.29, 0]} castShadow />
          <Clothes role={role} g={g} m={m} />
          <mesh geometry={g.tube} material={m.joint} position={[0, 0.555, 0]} scale={[0.052, 0.09, 0.052]} />
          <mesh geometry={g.tube} material={m.dark} position={[0, 0.527, 0]} scale={[0.08, 0.022, 0.075]} />
          {/* A small light on the chest shows the same colour as the eyes. */}
          <mesh geometry={g.disc} material={m.eyes} position={[-0.115, 0.4, 0.133]} rotation={[Math.PI / 2, 0, 0]} scale={[0.3, 0.5, 0.3]} />
          <group ref={head} position={[0, 0.72, 0.01]}>
            <mesh geometry={g.head} material={m.shell} castShadow />
            {/* The face is a screen set into a bezel. */}
            <mesh geometry={g.face} material={m.joint} position={[0, -0.005, 0.128]} scale={[1.055, 1.08, 1]} />
            <mesh geometry={g.face} material={m.dark} position={[0, -0.005, 0.135]} />
            <group ref={eyes} position={[0, 0.015, 0.158]}>
              <mesh geometry={g.eye} material={m.eyes} position={[-0.062, 0, 0]} />
              <mesh geometry={g.eye} material={m.eyes} position={[0.062, 0, 0]} />
            </group>
            <mesh ref={smile} geometry={g.smile} material={m.eyes} position={[0, -0.042, 0.157]} rotation={[0, 0, Math.PI]} />
            {[-1, 1].map((s) => (
              <mesh key={s} geometry={g.disc} material={m.accent} position={[s * 0.177, 0, 0]} rotation={[0, 0, Math.PI / 2]} />
            ))}
            <Headwear role={role} side={side} g={g} m={m} />
          </group>
        </group>
        {armParts("left")}
        {armParts("right")}
      </group>
    </group>
  );
}

type Look = { role: AgentRole; g: ReturnType<typeof shapes>; m: Record<"shell" | "coat" | "accent" | "dark" | "joint" | "trousers" | "eyes", THREE.Material> };

/** Work clothes that tell the departments apart at a glance. */
function Clothes({ role, g, m }: Look) {
  const plate = (w: number, h: number, px: number, py: number, material: THREE.Material, turn = 0) => (
    // Shirt, then jacket, then tie: each layer sits a little further out.
    <mesh position={[px, py, material === m.shell ? 0.131 : material === m.coat ? 0.137 : 0.142]} rotation={[0, 0, turn]} material={material}>
      <boxGeometry args={[w, h, 0.014]} />
    </mesh>
  );
  const badge = plate(0.07, 0.045, 0.1, 0.38, m.shell);
  switch (role) {
    case "inventory":
      return (
        <>
          {plate(0.035, 0.34, -0.1, 0.3, m.shell)}
          {plate(0.035, 0.34, 0.1, 0.3, m.shell)}
          {plate(0.3, 0.035, 0, 0.2, m.shell)}
        </>
      );
    case "procurement":
      return (
        <>
          {plate(0.1, 0.24, 0, 0.38, m.shell)}
          {plate(0.05, 0.27, -0.062, 0.375, m.coat, 0.3)}
          {plate(0.05, 0.27, 0.062, 0.375, m.coat, -0.3)}
          {plate(0.026, 0.16, 0, 0.36, m.accent)}
        </>
      );
    case "finance":
      return (
        <>
          {plate(0.13, 0.2, 0, 0.41, m.shell)}
          {plate(0.042, 0.21, 0, 0.365, m.accent)}
          <mesh geometry={g.disc} material={m.accent} position={[0, 0.475, 0.135]} rotation={[Math.PI / 2, 0, 0]} scale={[0.5, 0.6, 0.42]} />
          {plate(0.05, 0.25, -0.092, 0.37, m.coat, 0.28)}
          {plate(0.05, 0.25, 0.092, 0.37, m.coat, -0.28)}
        </>
      );
    case "operations":
      return (
        <>
          {plate(0.045, 0.4, -0.105, 0.3, m.accent)}
          {plate(0.045, 0.4, 0.105, 0.3, m.accent)}
          {plate(0.34, 0.05, 0, 0.2, m.accent)}
        </>
      );
    case "verification":
      return (
        <>
          {plate(0.012, 0.36, 0, 0.27, m.accent)}
          {plate(0.055, 0.2, -0.05, 0.42, m.accent, 0.35)}
          {plate(0.055, 0.2, 0.05, 0.42, m.accent, -0.35)}
          {badge}
        </>
      );
  }
}

function Headwear({ role, side, g, m }: Look & { side: number }) {
  switch (role) {
    case "inventory":
      return (
        <group position={[0, 0.095, -0.005]}>
          <mesh material={m.accent} castShadow>
            <sphereGeometry args={[0.172, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <mesh material={m.accent} position={[0, 0.012, 0.16]} scale={[1, 0.12, 0.9]}>
            <sphereGeometry args={[0.125, 20, 10]} />
          </mesh>
        </group>
      );
    case "procurement":
      return (
        <group>
          <mesh material={m.dark} rotation={[0, 0, 0]}>
            <torusGeometry args={[0.186, 0.012, 8, 28, Math.PI]} />
          </mesh>
          <mesh material={m.dark} position={[side * -0.16, -0.065, 0.1]} rotation={[1.2, side * 0.45, 0]} scale={[0.006, 0.17, 0.006]} geometry={g.tube} />
          <mesh material={m.accent} position={[side * -0.12, -0.095, 0.18]}>
            <sphereGeometry args={[0.019, 12, 8]} />
          </mesh>
        </group>
      );
    case "finance":
      return (
        <group position={[0, 0.015, 0.166]}>
          {[-1, 1].map((s) => (
            <mesh key={s} material={m.accent} position={[s * 0.064, 0, 0]}>
              <torusGeometry args={[0.048, 0.0065, 8, 26]} />
            </mesh>
          ))}
          <mesh material={m.accent} geometry={g.tube} rotation={[0, 0, Math.PI / 2]} scale={[0.005, 0.034, 0.005]} />
        </group>
      );
    case "operations":
      return (
        <group position={[0, 0.095, 0]}>
          <mesh material={m.accent} castShadow>
            <sphereGeometry args={[0.182, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <mesh material={m.accent} geometry={g.tube} position={[0, 0.006, 0.018]} scale={[0.212, 0.014, 0.222]} />
          <mesh material={m.accent} position={[0, 0.1, 0]} rotation={[0, 0, 0]} scale={[0.18, 0.95, 1.05]}>
            <sphereGeometry args={[0.1, 14, 10]} />
          </mesh>
        </group>
      );
    case "verification":
      return (
        <group>
          <mesh material={m.accent} position={[0.062, 0.015, 0.175]}>
            <torusGeometry args={[0.046, 0.011, 10, 26]} />
          </mesh>
          <mesh material={m.accent} position={[0, 0.115, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.88, 1.5]}>
            <torusGeometry args={[0.15, 0.014, 8, 32]} />
          </mesh>
          <mesh geometry={g.tube} material={m.joint} position={[-0.1, 0.2, 0]} scale={[0.006, 0.1, 0.006]} />
          <mesh material={m.accent} position={[-0.1, 0.255, 0]}>
            <sphereGeometry args={[0.02, 12, 8]} />
          </mesh>
        </group>
      );
  }
}
