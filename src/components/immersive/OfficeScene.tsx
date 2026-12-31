"use client";

import { Environment, Html, Lightformer } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { memo, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { BenchmarkReport } from "@/lib/benchmarks/types";
import { CUBICLE, DEPARTMENT_LIST, DEPARTMENTS, MANAGER, MEETING, OFFICE, SEAT_Z, TARGETS, type TargetId } from "@/lib/immersive/office-config";
import type { Quality } from "@/lib/immersive/settings";
import { handoffs, isBusy, STATUS_LABELS, type AgentVisual } from "@/lib/immersive/state-adapter";
import type { AgentRole, ExecutionEvent } from "@/types/domain";
import { ACTOR_NAMES } from "../labels";
import { AgentCharacter } from "./AgentCharacter";
import { buildOffice } from "./build-office";
import { createMaterials, disposeMaterials } from "./materials";
import type { Player } from "./player";
import { Pulses } from "./Pulses";
import { Surface, useScreen } from "./ScreenSurface";
import { drawActivity, drawBenchmark, drawBrand, departmentRecords, drawBusinessWall, drawChip, drawDepartment, drawDirectory, drawManager, drawSign, STATUS_COLORS, type WallData } from "./screens";

export interface OfficeData extends WallData {
  events: ExecutionEvent[];
  benchmark: BenchmarkReport | null;
  /** The agent that is busy right now, if any. */
  active: AgentRole | null;
}

interface SceneProps {
  data: OfficeData;
  quality: Quality;
  overview: boolean;
  target: TargetId | null;
  player: Player;
  still: boolean;
  onVisit: (role: AgentRole) => void;
}

export function OfficeScene({ data, quality, overview, target, player, still, onVisit }: SceneProps) {
  const messages = useMemo(() => handoffs(data.events), [data.events]);
  return (
    <>
      <color attach="background" args={["#18263a"]} />
      <Lights quality={quality} />
      <Building shadows={quality !== "low"} />
      <Signs benchmark={data.benchmark} />
      <MainDisplays data={data} />
      {DEPARTMENT_LIST.map(({ role }) => (
        <Department
          key={role}
          agent={data.agents[role]}
          data={data}
          lamp={quality !== "low"}
          overview={overview}
          player={player}
          still={still}
          onVisit={onVisit}
        />
      ))}
      <Pulses messages={messages} still={still} far={overview} />
      {target && target !== "manager" && !overview && <Highlight id={target} />}
    </>
  );
}

const Building = memo(function Building({ shadows }: { shadows: boolean }) {
  const built = useMemo(() => buildOffice(), []);
  const materials = useMemo(() => createMaterials(), []);
  const ceiling = useRef<THREE.Group>(null);
  useEffect(
    () => () => {
      disposeMaterials(materials);
      for (const { geometry } of [...built.room, ...built.ceiling]) geometry.dispose();
    },
    [built, materials],
  );
  useFrame(({ camera }) => {
    if (ceiling.current) ceiling.current.visible = camera.position.y < OFFICE.height;
  });
  const flat = new Set(["glass", "sky", "panel", "warmLight", "floor"]);
  return (
    <>
      {built.room.map(({ material, geometry }) => (
        <mesh key={material} geometry={geometry} material={materials[material]} castShadow={shadows && !flat.has(material)} receiveShadow={material !== "glass"} renderOrder={material === "glass" ? 2 : 0} />
      ))}
      <group ref={ceiling}>
        {built.ceiling.map(({ material, geometry }) => (
          <mesh key={material} geometry={geometry} material={materials[material]} />
        ))}
      </group>
    </>
  );
});

const Lights = memo(function Lights({ quality }: { quality: Quality }) {
  return (
    <>
      <hemisphereLight args={["#eef3fb", "#b9a88f", 1.5]} />
      <directionalLight
        position={[-13, 17, 12]}
        intensity={1.9}
        color="#ffe8c9"
        castShadow={quality !== "low"}
        shadow-mapSize={quality === "high" ? [4096, 4096] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-19}
        shadow-camera-right={19}
        shadow-camera-top={17}
        shadow-camera-bottom={-17}
        shadow-camera-near={1}
        shadow-camera-far={52}
      />
      <directionalLight position={[8, 10, 14]} intensity={0.5} color="#cfe0ff" />
      {/* Reflections come from a few drawn light shapes. Nothing is downloaded. */}
      <Environment resolution={quality === "high" ? 256 : 128} frames={1} environmentIntensity={0.5}>
        <color attach="background" args={["#51606f"]} />
        <Lightformer form="rect" intensity={3} position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[14, 3, 1]} />
        <Lightformer form="rect" intensity={2.4} position={[0, 8, -7]} rotation-x={Math.PI / 2} scale={[14, 2, 1]} />
        <Lightformer form="rect" intensity={2.2} color="#cfe3ff" position={[-10, 3, 0]} rotation-y={Math.PI / 2} scale={[22, 4, 1]} />
        <Lightformer form="rect" intensity={1.8} color="#ffe3bd" position={[10, 3, 0]} rotation-y={-Math.PI / 2} scale={[22, 4, 1]} />
      </Environment>
    </>
  );
});

/** Signs that never change. */
const Signs = memo(function Signs({ benchmark }: { benchmark: BenchmarkReport | null }) {
  return (
    <>
      <Surface size={[4.7, 1.22]} position={[-6.35, 2.35, 4.5]} density={1050 / 4.7} draw={drawBrand} transparent />
      <Surface size={[5, 0.5]} position={[0, 3.22, 4.52]} density={200} transparent draw={(p) => drawSign(p, "Meet the AI workforce", "#fff7ea", 58)} />
      <Surface size={[0.82, 1.72]} position={[3.1, 0.99, 5.351]} density={650} draw={drawDirectory} />
      <Surface size={[4.08, 1.86]} position={[MEETING.x, 1.75, MEETING.z + CUBICLE.wallZ + 0.16]} density={300} draw={(p) => drawBenchmark(p, benchmark)} version={benchmark} />
      <Surface size={[3, 0.3]} position={[MEETING.x, 2.86, MEETING.z + CUBICLE.wallZ + 0.09]} density={300} transparent draw={(p) => drawSign(p, "Meeting room", "#eef4f8", 58)} />
      {DEPARTMENT_LIST.map(({ role, x, z, side, accent }) => (
        <group key={role} position={[x, 0, z]}>
          <Surface size={[3, 0.3]} position={[-side * 1.75, 2.79, CUBICLE.wallZ + 0.11]} density={300} transparent draw={(p) => drawSign(p, `${ACTOR_NAMES[role]} Agent`, "#ffffff", 62)} />
          {/* Blade signs over the corridor, readable from both ends. */}
          <Surface size={[1.4, 0.3]} position={[-side * 4.2, 2.74, -0.762]} density={300} transparent draw={(p) => drawSign(p, ACTOR_NAMES[role], accent, 58)} />
          <Surface size={[1.4, 0.3]} position={[-side * 4.2, 2.74, -0.838]} rotation={[0, Math.PI, 0]} density={300} transparent draw={(p) => drawSign(p, ACTOR_NAMES[role], accent, 58)} />
        </group>
      ))}
    </>
  );
});

function MainDisplays({ data }: { data: OfficeData }) {
  const version = JSON.stringify([data.latest, data.running, data.outcome, data.incident?.id, data.shop.clockHour, Object.values(data.agents).map((a) => a.status), data.events.length]);
  return (
    <>
      <Surface size={[6.55, 2.85]} position={[0, 2, OFFICE.back + 0.12]} density={2048 / 6.55} draw={(p) => drawBusinessWall(p, data)} version={version} />
      <Surface size={[1.85, 0.6]} position={[0, 1.112, MANAGER.z - 0.043]} rotation={[-Math.PI / 2 + 0.62, 0, 0]} density={1024 / 1.85} draw={(p) => drawManager(p, data)} version={version} />
    </>
  );
}

interface DepartmentProps {
  agent: AgentVisual;
  data: OfficeData;
  lamp: boolean;
  overview: boolean;
  player: Player;
  still: boolean;
  onVisit: (role: AgentRole) => void;
}

function Department({ agent, data, lamp, overview, player, still, onVisit }: DepartmentProps) {
  const { role } = agent;
  const { x, z, side, accent } = DEPARTMENTS[role];
  const activity = JSON.stringify(agent);
  const figures = useScreen(1024, 614, (p) => drawDepartment(p, role, data.shop, data.events), departmentRecords(role, data.shop, data.events));
  const doing = useScreen(1024, 614, (p) => drawActivity(p, agent), activity);
  const chip = useScreen(620, 110, (p) => drawChip(p, agent), activity);
  const busy = isBusy(agent.status);

  return (
    <group>
      <group position={[x, 0, z]}>
        {/* Wall display and both desk monitors share two textures. */}
        <mesh position={[-side * 1.75, 1.75, CUBICLE.wallZ + 0.168]}>
          <planeGeometry args={[2.72, 1.6]} />
          <meshBasicMaterial map={figures} toneMapped={false} />
        </mesh>
        {([[-1, figures], [1, doing]] as const).map(([s, map]) => (
          <group key={s} position={[s * 0.76, 0.76, 0.46]} rotation={[0, Math.PI + s * 0.42, 0]}>
            <mesh position={[0, 0.326, 0]}>
              <planeGeometry args={[0.605, 0.362]} />
              <meshBasicMaterial map={map} toneMapped={false} />
            </mesh>
            {/* A lit badge on the back, facing the visitor. */}
            <mesh position={[0, 0.326, -0.0615]} rotation={[0, Math.PI, 0]}>
              <circleGeometry args={[0.045, 28]} />
              <meshBasicMaterial color={accent} toneMapped={false} />
            </mesh>
          </group>
        ))}
        <StatusLight status={agent.status} accent={accent} lamp={lamp} still={still} />
        {!overview && (
          <sprite position={[0, 1.83, SEAT_Z + 0.02]} scale={[0.95, 0.1685, 1]}>
            <spriteMaterial map={chip} transparent depthWrite={false} toneMapped={false} />
          </sprite>
        )}
        {overview && (
          <Html position={[side * 1.9, 2.75, -2.6]} center zIndexRange={[5, 0]}>
            <button
              type="button"
              onClick={() => onVisit(role)}
              className="flex items-center gap-2 whitespace-nowrap rounded-full border border-white/20 bg-[#0d1826]/90 px-3 py-1.5 text-sm font-medium text-white shadow-lg hover:border-white/60"
            >
              <span className="size-2.5 rounded-full" style={{ background: busy ? STATUS_COLORS[agent.status] : accent }} />
              {ACTOR_NAMES[role]}
              <span className="text-xs font-normal" style={{ color: STATUS_COLORS[agent.status] }}>{STATUS_LABELS[agent.status]}</span>
            </button>
          </Html>
        )}
        {overview && (
          <mesh position={[0, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} onClick={(e) => e.delta < 5 && onVisit(role)}>
            <planeGeometry args={[6.7, 5.6]} />
            <meshBasicMaterial color={accent} transparent opacity={busy ? 0.28 : 0.0} depthWrite={false} />
          </mesh>
        )}
      </group>
      <AgentCharacter agent={agent} player={player} still={still} />
    </group>
  );
}

const LIGHT: Record<AgentVisual["status"], [color: string | null, strength: number]> = {
  idle: [null, 0.55],
  thinking: [null, 1.5],
  working: [null, 1.9],
  approval: [null, 1.9],
  communicating: [null, 1.9],
  retry: ["#ff9a2e", 1.9],
  error: ["#ff4d3d", 1.7],
  done: ["#4fce8d", 1.1],
  failed: ["#ff4d3d", 1.5],
};

/** The strip along the top of the back wall, and the lamp that colours the desk. */
function StatusLight({ status, accent, lamp, still }: { status: AgentVisual["status"]; accent: string; lamp: boolean; still: boolean }) {
  const strip = useRef<THREE.MeshBasicMaterial>(null);
  const light = useRef<THREE.PointLight>(null);
  const goal = useRef(new THREE.Color(accent));
  useFrame(({ clock }, delta) => {
    const [color, strength] = LIGHT[status];
    const breath = !still && status === "thinking" ? 0.8 + Math.sin(clock.elapsedTime * 3) * 0.2 : 1;
    const ease = 1 - Math.exp(-Math.min(delta, 0.1) * 6);
    goal.current.set(color ?? accent);
    if (light.current) {
      light.current.color.lerp(goal.current, ease);
      light.current.intensity += (strength * breath * 3.2 - light.current.intensity) * ease;
    }
    goal.current.multiplyScalar(strength * breath);
    strip.current?.color.lerp(goal.current, ease);
  });
  return (
    <>
      <mesh position={[0, CUBICLE.wallHeight - 0.045, CUBICLE.wallZ + 0.14]}>
        <boxGeometry args={[6.9, 0.035, 0.035]} />
        <meshBasicMaterial ref={strip} color={accent} toneMapped={false} />
      </mesh>
      {lamp && <pointLight ref={light} position={[0, 2.35, 0.9]} color={accent} intensity={1.6} distance={5.5} decay={1.7} />}
    </>
  );
}

/** Corner brackets around whatever would react to E. */
function Highlight({ id }: { id: TargetId }) {
  const geometry = useMemo(() => {
    const parts = TARGETS.filter((t) => t.id === id);
    // For a department, frame the person, not the desk and the wall behind them.
    const boxes = parts.slice(0, 1);
    const min = [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.min[i])) - 0.04);
    const max = [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.max[i])) + 0.04);
    const points: number[] = [];
    for (let corner = 0; corner < 8; corner += 1) {
      const at = [0, 1, 2].map((i) => ((corner >> i) & 1 ? max[i] : min[i]));
      for (let axis = 0; axis < 3; axis += 1) {
        const length = Math.min(0.28, (max[axis] - min[axis]) / 3);
        const end = [...at];
        end[axis] += (corner >> axis) & 1 ? -length : length;
        points.push(...at, ...end);
      }
    }
    const lines = new THREE.BufferGeometry();
    lines.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    return lines;
  }, [id]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial color="#ffffff" transparent opacity={0.5} toneMapped={false} />
    </lineSegments>
  );
}

