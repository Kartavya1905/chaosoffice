"use client";

import { useEffect, useRef } from "react";
import { CUBICLE, DEPARTMENT_LIST, MANAGER, MEETING, OBSTACLES, OFFICE, type TargetId } from "@/lib/immersive/office-config";
import { isBusy, STATUS_LABELS, type AgentVisual } from "@/lib/immersive/state-adapter";
import type { AgentRole } from "@/types/domain";
import { ACTOR_NAMES } from "../../labels";
import type { Player } from "../player";
import { STATUS_COLORS } from "../screens";

interface Props {
  agents: Record<AgentRole, AgentVisual>;
  player: Player;
  /** With this, places become buttons. */
  onGo?: (id: TargetId) => void;
  className?: string;
}

const pressable = (label: string, go: () => void) => ({
  role: "button",
  tabIndex: 0,
  "aria-label": label,
  className: "cursor-pointer focus-visible:outline-2",
  onClick: go,
  onKeyDown: (event: React.KeyboardEvent) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    go();
  },
});

/** The same floor plan the walls and collisions use, seen from above. */
export function Minimap({ agents, player, onGo, className }: Props) {
  const marker = useRef<SVGGElement>(null);
  useEffect(() => {
    let frame = 0;
    const move = () => {
      marker.current?.setAttribute("transform", `translate(${player.x.toFixed(2)} ${player.z.toFixed(2)}) rotate(${((-player.yaw * 180) / Math.PI).toFixed(1)})`);
      frame = requestAnimationFrame(move);
    };
    move();
    return () => cancelAnimationFrame(frame);
  }, [player]);
  const { halfWidth: w, front, back } = OFFICE;
  return (
    <svg
      viewBox={`${-w - 0.5} ${back - 0.5} ${w * 2 + 1} ${front - back + 1}`}
      className={className}
      {...(onGo ? { role: "group", "aria-label": "Office map" } : { "aria-hidden": true })}
    >
      <rect x={-w} y={back} width={w * 2} height={front - back} fill="#1b2c42" stroke="#5a7089" strokeWidth={0.18} rx={0.2} />
      <rect x={-2.2} y={-11.3} width={4.4} height={15.4} fill="#24384f" />
      {DEPARTMENT_LIST.map(({ role, x, z, accent }) => {
        const { status } = agents[role];
        const busy = isBusy(status);
        return (
          <g key={role} {...(onGo ? pressable(`Go to ${ACTOR_NAMES[role]}, ${STATUS_LABELS[status]}`, () => onGo(role)) : {})}>
            <rect x={x - CUBICLE.halfWidth + 0.1} y={z - 2.85} width={6.8} height={5.7} rx={0.25} fill={accent} fillOpacity={busy ? 0.55 : 0.2} stroke={accent} strokeWidth={busy ? 0.26 : 0.1} />
            <text x={x} y={z + 2.2} textAnchor="middle" fontSize={1.04} paintOrder="stroke" stroke="#0d1826" strokeWidth={0.22} strokeLinejoin="round" fill="#fff" fontWeight={500}>{ACTOR_NAMES[role]}</text>
            <circle cx={x + 2.8} cy={z - 2.1} r={0.36} fill={STATUS_COLORS[status]} />
          </g>
        );
      })}
      <g {...(onGo ? pressable("Go to the meeting room", () => onGo("benchmark")) : {})}>
        <rect x={MEETING.x - 3.4} y={MEETING.z - 2.85} width={6.8} height={5.7} rx={0.25} fill="#8fa5b8" fillOpacity={0.16} />
        <text x={MEETING.x} y={MEETING.z + 2.2} textAnchor="middle" fontSize={1.04} paintOrder="stroke" stroke="#0d1826" strokeWidth={0.22} strokeLinejoin="round" fill="#fff" fontWeight={500}>Meeting</text>
      </g>
      {OBSTACLES.map((box, i) => (
        <rect key={i} x={box.min[0]} y={box.min[2]} width={box.max[0] - box.min[0]} height={box.max[2] - box.min[2]} fill={box.glass ? "#9fc6de" : "#8094a8"} fillOpacity={0.75} pointerEvents="none" />
      ))}
      {onGo && (
        <g {...pressable("Go to the operations wall", () => onGo("business"))}>
          <rect x={-3.3} y={back + 0.1} width={6.6} height={2} fill="#fff" fillOpacity={0.08} />
          <text x={0} y={back + 1.6} textAnchor="middle" fontSize={1.2} fill="#fff">Operations wall</text>
        </g>
      )}
      <g {...(onGo ? pressable("Go to the manager station", () => onGo("manager")) : {})}>
        <rect x={MANAGER.x - 2.6} y={MANAGER.z - 1} width={5.2} height={3.2} fill="transparent" />
        <circle cx={MANAGER.x + 1.3} cy={MANAGER.z} r={0.34} fill="#ff5a4a" />
        <text x={MANAGER.x} y={MANAGER.z + 1.75} textAnchor="middle" fontSize={1.04} paintOrder="stroke" stroke="#0d1826" strokeWidth={0.22} strokeLinejoin="round" fill="#fff" fontWeight={500}>Manager</text>
      </g>
      <g ref={marker} pointerEvents="none">
        <path d="M0 0L-1.5 -3.2A3.6 3.6 0 0 1 1.5 -3.2Z" fill="#fff" fillOpacity={0.22} />
        <path d="M0 -0.95L0.62 0.6L0 0.25L-0.62 0.6Z" fill="#fff" stroke="#0d1826" strokeWidth={0.12} />
      </g>
    </svg>
  );
}
