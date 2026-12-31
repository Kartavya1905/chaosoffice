"use client";

import { useEffect, useState } from "react";
import { Screen, type Pen } from "./screens";

/** Rises once web fonts are ready, so screens drawn before that are redrawn. */
function useFontsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void document.fonts.ready.then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);
  return ready;
}

/** A texture that repaints when `version` changes. */
export function useScreen(width: number, height: number, draw: (pen: Pen) => void, version: unknown) {
  const [screen] = useState(() => new Screen(width, height));
  const fonts = useFontsReady();
  useEffect(() => {
    screen.paint(draw);
    // `draw` is new on every render; `version` says when its data really changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, version, fonts]);
  useEffect(() => () => screen.dispose(), [screen]);
  return screen.texture;
}

interface SurfaceProps {
  size: [number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
  /** Pixels per metre. */
  density: number;
  draw: (pen: Pen) => void;
  version?: unknown;
  /** Signs are painted on a wall; displays are lit from behind. */
  lit?: boolean;
  transparent?: boolean;
}

export function Surface({ size, position, rotation, density, draw, version = 0, lit = true, transparent = false }: SurfaceProps) {
  const texture = useScreen(Math.round(size[0] * density), Math.round(size[1] * density), draw, version);
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={size} />
      {lit ? (
        <meshBasicMaterial map={texture} toneMapped={false} transparent={transparent} />
      ) : (
        <meshStandardMaterial map={texture} transparent={transparent} roughness={0.7} />
      )}
    </mesh>
  );
}
