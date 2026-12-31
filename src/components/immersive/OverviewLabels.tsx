"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";
import { DEPARTMENT_LIST, DEPARTMENTS, MANAGER, OFFICE, type TargetId } from "@/lib/immersive/office-config";
import { isBusy, STATUS_LABELS, type AgentVisual } from "@/lib/immersive/state-adapter";
import type { AgentRole } from "@/types/domain";
import { ACTOR_NAMES } from "../labels";
import { STATUS_COLORS } from "./screens";

/**
 * Names shown over the office from above. They are ordinary page elements next
 * to the canvas, not React roots inside it, so switching views never unmounts a
 * root while another is rendering. The scene only moves them.
 */
export type LabelElements = React.RefObject<Partial<Record<TargetId, HTMLElement | null>>>;

const ANCHORS: { id: TargetId; at: THREE.Vector3; outside: boolean }[] = [
  // Beside the building, so a name never covers the people it belongs to.
  ...DEPARTMENT_LIST.map(({ role, side, z }) => ({ id: role as TargetId, at: new THREE.Vector3(side * (OFFICE.halfWidth + 0.7), 1.5, z - 0.6), outside: true })),
  { id: "manager", at: new THREE.Vector3(MANAGER.x, 1.2, MANAGER.z + 1.5), outside: false },
];
const EDGE = 12;

/** Lives inside the canvas and places the labels each frame. */
export function LabelPlacer({ labels }: { labels: LabelElements }) {
  const spare = useRef({ point: new THREE.Vector3(), centre: new THREE.Vector3(), places: ANCHORS.map((anchor) => ({ ...anchor, x: 0, y: 0, left: false, shown: false })) });
  useFrame(({ camera, size }) => {
    const { point, centre, places } = spare.current;
    for (const place of places) {
      const element = labels.current?.[place.id];
      if (!element) continue;
      point.copy(place.at).project(camera);
      place.left = point.x < centre.set(0, 1.5, place.at.z).project(camera).x;
      const { offsetWidth: w, offsetHeight: h } = element;
      const x = ((point.x + 1) / 2) * size.width - (place.outside ? (place.left ? w : 0) : w / 2);
      place.x = Math.min(size.width - w - EDGE, Math.max(EDGE, x));
      place.y = ((1 - point.y) / 2) * size.height - h / 2;
      place.shown = point.z < 1;
    }
    // From the top down, so names never cover each other when zoomed out or turned.
    places.sort((a, b) => a.y - b.y);
    let left = -Infinity;
    let right = -Infinity;
    for (const { id, outside, left: onLeft, x, y, shown } of places) {
      const element = labels.current?.[id];
      if (!element) continue;
      const top = outside ? Math.max(y, onLeft ? left : right) : y;
      if (outside && onLeft) left = top + element.offsetHeight + 4;
      else if (outside) right = top + element.offsetHeight + 4;
      element.style.transform = `translate(${Math.round(x)}px, ${Math.round(top)}px)`;
      element.style.visibility = shown ? "visible" : "hidden";
    }
  });
  return null;
}

interface Props {
  labels: LabelElements;
  agents: Record<AgentRole, AgentVisual>;
  onVisit: (id: TargetId) => void;
}

export function OverviewLabels({ labels, agents, onVisit }: Props) {
  const store = (id: TargetId) => (element: HTMLElement | null) => {
    labels.current[id] = element;
  };
  const look = "pointer-events-auto invisible absolute left-0 top-0 flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/20 bg-[#0d1826]/90 px-3 py-1.5 text-left text-sm text-white shadow-lg hover:border-white/60";
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {DEPARTMENT_LIST.map(({ role }) => {
        const agent = agents[role];
        const detail = isBusy(agent.status) && agent.tool ? agent.tool : STATUS_LABELS[agent.status];
        return (
          <button key={role} ref={store(role)} type="button" onClick={() => onVisit(role)} aria-label={`Visit ${ACTOR_NAMES[role]}: ${detail}`} className={look}>
            <span className="h-8 w-1 rounded-full" style={{ background: DEPARTMENTS[role].accent }} />
            <span>
              <span className="block font-semibold leading-tight">{ACTOR_NAMES[role]}</span>
              <span className="block text-xs leading-tight" style={{ color: STATUS_COLORS[agent.status] }}>{detail}</span>
            </span>
          </button>
        );
      })}
      <button ref={store("manager")} type="button" onClick={() => onVisit("manager")} className={look}>
        <span className="size-2.5 rounded-full bg-[#ff5a4a]" /> Manager station
      </button>
    </div>
  );
}
