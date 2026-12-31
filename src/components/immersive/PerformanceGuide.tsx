"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Quality } from "@/lib/immersive/settings";

const WINDOW = 3;

/**
 * Measures the real frame rate. On automatic it steps down when the picture
 * is slow, and tries High once when there is clearly room for it.
 */
export function PerformanceGuide({ auto, quality, onChange, readout }: { auto: boolean; quality: Quality; onChange: (quality: Quality) => void; readout: React.RefObject<HTMLSpanElement | null> }) {
  const state = useRef({ frames: 0, time: 0, skip: 2, capped: false, shown: 0, shownTime: 0, beat: -1 });
  useFrame(({ gl }, delta) => {
    const s = state.current;
    // Almost everything that casts a shadow stands still, so shadows are redrawn at intervals.
    gl.shadowMap.autoUpdate = false;
    s.beat = (s.beat + 1) % 12;
    if (s.beat === 0) gl.shadowMap.needsUpdate = true;
    if (delta > 1) return; // The tab was hidden.
    s.shown += 1;
    s.shownTime += delta;
    if (s.shownTime >= 0.5) {
      if (readout.current) readout.current.textContent = `${Math.round(s.shown / s.shownTime)} fps`;
      s.shown = s.shownTime = 0;
    }
    // Loading and compiling make the first moments slow, so they do not count.
    if (s.skip > 0) {
      s.skip -= delta;
      return;
    }
    s.frames += 1;
    s.time += delta;
    if (s.time < WINDOW) return;
    const fps = s.frames / s.time;
    s.frames = s.time = 0;
    if (!auto) return;
    if (fps < 36 && quality !== "low") {
      s.capped = true;
      s.skip = 2;
      onChange(quality === "high" ? "medium" : "low");
    } else if (fps > 57 && quality === "medium" && !s.capped) {
      s.skip = 2;
      onChange("high");
    }
  });
  return null;
}
