"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { DEPARTMENTS, SEAT_Z } from "@/lib/immersive/office-config";
import type { Handoff } from "@/lib/immersive/state-adapter";
import { ACTOR_NAMES } from "../labels";
import { useScreen } from "./ScreenSurface";

const LIFE = 3.6;
const DOTS = 5;

/** One light path per real message between two agents. It fades by itself. */
export function Pulses({ messages, still, far }: { messages: Handoff[]; still: boolean; far: boolean }) {
  // Messages from before this view opened belong to the past.
  const [first] = useState(() => messages.at(-1)?.seq ?? -1);
  const latest = messages.filter((m) => m.seq > first).slice(-2);
  return latest.map((message) => <Pulse key={`${message.seq}-${message.from}`} message={message} still={still} far={far} />);
}

/** `far` draws it larger, for the overview. */
function Pulse({ message, still, far }: { message: Handoff; still: boolean; far: boolean }) {
  const from = DEPARTMENTS[message.from];
  const to = DEPARTMENTS[message.to];
  const { curve, tube } = useMemo(() => {
    const start = new THREE.Vector3(from.x, 1.75, from.z + SEAT_Z);
    const end = new THREE.Vector3(to.x, 1.75, to.z + SEAT_Z);
    const over = (p: THREE.Vector3, side: number) => new THREE.Vector3(side * 2.7, 2.75, p.z + 0.5);
    const path = new THREE.CatmullRomCurve3([start, over(start, from.side), new THREE.Vector3((from.side + to.side) * 1.1, 2.9, (start.z + end.z) / 2 + 0.4), over(end, to.side), end], false, "centripetal");
    return { curve: path, tube: new THREE.TubeGeometry(path, 64, far ? 0.06 : 0.014, 6) };
  }, [from, to, far]);
  const line = useMemo(() => new THREE.MeshBasicMaterial({ color: from.accent, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), [from]);
  const group = useRef<THREE.Group>(null);
  const card = useRef<THREE.Sprite>(null);
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const age = useRef(0);
  const texture = useScreen(
    900,
    190,
    (p) => {
      p.fill("rgba(13,24,38,0.92)", 4, 4, 892, 182, 34);
      p.fill(from.accent, 34, 38, 14, 114, 7);
      // An envelope, so a message reads as one from across the room.
      p.c.strokeStyle = "#eef4f8";
      p.c.lineWidth = 6;
      p.c.strokeRect(76, 62, 84, 60);
      p.c.beginPath();
      p.c.moveTo(76, 64);
      p.c.lineTo(118, 98);
      p.c.lineTo(160, 64);
      p.c.stroke();
      p.text(`${ACTOR_NAMES[message.from]} to ${ACTOR_NAMES[message.to]}`, 194, 70, 38, from.accent, { weight: 650 });
      p.wrap(message.message, 194, 116, 34, 670, 2, "#eef4f8");
    },
    message.seq,
  );
  useEffect(
    () => () => {
      tube.dispose();
      line.dispose();
    },
    [tube, line],
  );

  useFrame((_, delta) => {
    if (!group.current) return;
    age.current += Math.min(delta, 0.1);
    const t = age.current;
    group.current.visible = t < LIFE;
    if (t >= LIFE) return;
    const fade = Math.min(1, t * 4, (LIFE - t) * 1.6);
    line.opacity = fade * 0.55;
    const travelled = still ? 1 : Math.min(1, t / 1.9);
    group.current.children.forEach((child, i) => {
      if (i >= DOTS) return;
      const at = Math.max(0, travelled - i * 0.035);
      curve.getPointAt(at, child.position);
      child.scale.setScalar(fade * (1 - i * 0.16) * (far ? 4.6 : 1));
    });
    // The floor lights up at the sender first, then at the receiver when the message lands.
    rings.current.forEach((ring, i) => {
      if (!ring) return;
      const since = t - (i && !still ? 1.7 : 0);
      ring.visible = since > 0;
      if (since <= 0) return;
      const wave = still ? 1 : 1 + ((since * 0.9) % 1) * 0.35;
      ring.scale.setScalar(wave);
      (ring.material as THREE.MeshBasicMaterial).opacity = fade * (still ? 0.8 : 1.3 - ((since * 0.9) % 1));
    });
    if (card.current) {
      curve.getPointAt(0.5, card.current.position);
      if (far) card.current.position.set(0, 3.4, Math.max(card.current.position.z, -2.4) + 2.4); // Over the corridor, clear of the names.
      else card.current.position.y -= 0.42;
      card.current.material.opacity = fade;
    }
  });

  return (
    <group ref={group}>
      {Array.from({ length: DOTS }, (_, i) => (
        <mesh key={i}>
          <sphereGeometry args={[0.05, 14, 10]} />
          <meshBasicMaterial color={from.accent} toneMapped={false} />
        </mesh>
      ))}
      <mesh geometry={tube} material={line} />
      {[from, to].map((place, i) => (
        <mesh key={place.role} ref={(node) => void (rings.current[i] = node)} position={[place.x, 0.07, place.z]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
          <ringGeometry args={[1.75, 1.9, 56]} />
          <meshBasicMaterial color={place.accent} transparent opacity={0} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
      <sprite ref={card} renderOrder={10} scale={far ? [10.4, 2.2, 1] : [1.75, 0.37, 1]}>
        <spriteMaterial map={texture} transparent opacity={0} depthWrite={false} depthTest={!far} toneMapped={false} />
      </sprite>
    </group>
  );
}
