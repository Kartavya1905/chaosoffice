"use client";

import { useEffect, useRef } from "react";
import { Pen } from "../screens";

/** The wall display of a department, flat and readable. Same drawing, same records. */
export function ScreenPicture({ label, draw }: { label: string; draw: (pen: Pen) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, 1024, 614);
    draw(new Pen(context, 1024, 614));
  });
  return <canvas ref={canvas} width={1024} height={614} role="img" aria-label={label} className="mt-5 block w-full rounded-md" />;
}
