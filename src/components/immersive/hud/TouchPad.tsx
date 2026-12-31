"use client";

import { useRef } from "react";

/** A thumb pad for touch screens. Looking around is dragging anywhere else. */
export function TouchPad({ pad }: { pad: React.RefObject<{ forward: number; right: number }> }) {
  const knob = useRef<HTMLDivElement>(null);
  const set = (x: number, y: number) => {
    const length = Math.max(1, Math.hypot(x, y));
    pad.current = { forward: -y / length, right: x / length };
    if (knob.current) knob.current.style.transform = `translate(${(x / length) * 32}px, ${(y / length) * 32}px)`;
  };
  const move = (event: React.PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect();
    set(((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1);
  };
  return (
    <div
      aria-hidden="true"
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event);
      }}
      onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && move(event)}
      onPointerUp={() => set(0, 0)}
      onPointerCancel={() => set(0, 0)}
      className="pointer-events-auto absolute bottom-28 left-4 hidden size-28 touch-none items-center justify-center rounded-full border border-white/30 bg-black/30 pointer-coarse:flex"
    >
      <div ref={knob} className="size-12 rounded-full bg-white/70" />
    </div>
  );
}
