import * as THREE from "three";
import { DEPARTMENT_LIST } from "@/lib/immersive/office-config";
import type { AgentRole } from "@/types/domain";

/** A small repeatable random source, so the office looks the same on every visit. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function paint(width: number, height: number, draw: (c: CanvasRenderingContext2D, random: () => number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!, seeded(7));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** `metres` is how much floor one copy of the texture covers. */
function tile(texture: THREE.Texture, metres: number) {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.setScalar(1 / metres);
  return texture;
}

const wood = (base: string, dark: string, plank: number) =>
  paint(512, 512, (c, random) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += plank) {
      c.globalAlpha = 0.05 + random() * 0.16;
      c.fillStyle = random() > 0.5 ? dark : "#ffe2b8";
      c.fillRect(0, y, 512, plank);
      c.strokeStyle = dark;
      for (let i = 0; i < plank / 4; i += 1) {
        const gy = y + random() * plank;
        c.globalAlpha = 0.05 + random() * 0.14;
        c.lineWidth = 0.6 + random() * 1.4;
        c.beginPath();
        c.moveTo(0, gy);
        c.bezierCurveTo(170, gy + random() * 8 - 4, 340, gy + random() * 8 - 4, 512, gy);
        c.stroke();
      }
      c.globalAlpha = 0.55;
      c.fillStyle = dark;
      c.fillRect(0, y, 512, 1.5);
      c.fillRect(random() * 512, y, 1.5, plank);
    }
    c.globalAlpha = 1;
  });

const speckle = (base: string, tones: string[], count: number) =>
  paint(256, 256, (c, random) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < count; i += 1) {
      c.fillStyle = tones[Math.floor(random() * tones.length)];
      c.globalAlpha = 0.25 + random() * 0.35;
      c.fillRect(random() * 256, random() * 256, 1 + random() * 2, 1 + random() * 2);
    }
    // Loom lines, so the pile has a direction.
    c.fillStyle = tones[1];
    for (let y = 0; y < 256; y += 4) {
      c.globalAlpha = 0.05 + random() * 0.07;
      c.fillRect(0, y, 256, 1.5);
    }
    c.globalAlpha = 1;
  });

/** A soft dark patch that sits under furniture. */
export const contactShadow = () =>
  paint(128, 128, (c) => {
    c.shadowColor = "#000";
    c.shadowBlur = 26;
    c.shadowOffsetX = 200;
    c.fillRect(-200 + 30, 30, 68, 68);
  });

/** A calm late-afternoon skyline for the windows. */
const skyline = () =>
  paint(1024, 512, (c, random) => {
    const sky = c.createLinearGradient(0, 0, 0, 512);
    sky.addColorStop(0, "#7fb0dc");
    sky.addColorStop(0.55, "#c9dcea");
    sky.addColorStop(1, "#f6dcb8");
    c.fillStyle = sky;
    c.fillRect(0, 0, 1024, 512);
    for (const [tone, low, spread] of [["#9fb6c9", 210, 120], ["#7590a8", 130, 130], ["#536f8a", 60, 110]] as const) {
      for (let x = -20; x < 1024; ) {
        const w = 34 + random() * 58;
        const h = low + random() * spread;
        c.fillStyle = tone;
        c.fillRect(x, 512 - h, w, h);
        c.fillStyle = "#ffe9c4";
        for (let wy = 512 - h + 10; wy < 505; wy += 14)
          for (let wx = x + 6; wx < x + w - 6; wx += 10) {
            c.globalAlpha = random() > 0.62 ? 0.55 : 0.08;
            c.fillRect(wx, wy, 4, 6);
          }
        c.globalAlpha = 1;
        x += w + 2 + random() * 10;
      }
    }
  });

export type MaterialName =
  | "floor"
  | "carpet"
  | "rug"
  | "wall"
  | "partition"
  | "wood"
  | "slat"
  | "metal"
  | "charcoal"
  | "plastic"
  | "white"
  | "fabric"
  | "felt"
  | "cream"
  | "cardboard"
  | "leaf"
  | "leafDark"
  | "soil"
  | "paper"
  | "ceiling"
  | "panel"
  | "warmLight"
  | "sky"
  | "red"
  | "glass"
  | AgentRole
  | `${AgentRole}Dark`;

export type Materials = Record<MaterialName, THREE.Material>;

export function createMaterials(): Materials {
  const standard = (color: string, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, ...extra });
  const glow = (color: string, strength = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), toneMapped: false });
  const accents = Object.fromEntries(
    DEPARTMENT_LIST.flatMap(({ role, accent }) => [
      [role, standard(accent, 0.45)],
      [`${role}Dark`, standard(`#${new THREE.Color(accent).lerp(new THREE.Color("#2b3d54"), 0.56).getHexString()}`, 0.85)],
    ]),
  ) as unknown as Record<AgentRole | `${AgentRole}Dark`, THREE.Material>;
  const sky = tile(skyline(), 1);
  sky.repeat.set(1 / 9, 1 / 3.4);
  sky.offset.y = -0.1;
  return {
    ...accents,
    floor: standard("#ffffff", 0.42, { map: tile(wood("#bf9b74", "#80603f", 64), 1.7) }),
    carpet: standard("#ffffff", 0.98, { map: tile(speckle("#5b6b7d", ["#6d7e91", "#4c5b6c", "#7d8da0"], 9000), 1.4) }),
    rug: standard("#ffffff", 1, { map: tile(speckle("#c9bfae", ["#ddd4c5", "#b3a892", "#a4977f"], 9000), 1) }),
    wall: standard("#dfe3e4", 0.92),
    partition: standard("#3a4f6a", 0.85),
    wood: standard("#ffffff", 0.5, { map: tile(wood("#b08358", "#6a4629", 128), 1.3) }),
    slat: standard("#ffffff", 0.6, { map: tile(wood("#8f6139", "#4e3019", 256), 0.9) }),
    metal: standard("#aab3bb", 0.32, { metalness: 0.85 }),
    charcoal: standard("#262d37", 0.55, { metalness: 0.25 }),
    plastic: standard("#12171e", 0.38),
    white: standard("#f2f3f1", 0.45),
    fabric: standard("#3d4c60", 0.95),
    felt: standard("#ffffff", 1, { map: tile(speckle("#5d6f84", ["#6b7d92", "#52637a", "#75869a"], 5000), 0.8) }),
    cream: standard("#d8cfc0", 0.95),
    cardboard: standard("#c1935f", 0.9),
    leaf: standard("#4c8a55", 0.7),
    leafDark: standard("#2f6542", 0.75),
    soil: standard("#4a382b", 1),
    paper: standard("#fbfaf5", 0.9),
    ceiling: standard("#eceeed", 0.95, { emissive: "#c9ccca", emissiveIntensity: 0.55 }),
    panel: glow("#fff8ec", 1.15),
    warmLight: glow("#ffd9a0", 1.25),
    sky: new THREE.MeshBasicMaterial({ map: sky, toneMapped: false }),
    red: standard("#d6352b", 0.35, { emissive: "#7a120c", emissiveIntensity: 0.6 }),
    glass: new THREE.MeshPhysicalMaterial({
      color: "#cfe3ee",
      transparent: true,
      opacity: 0.1,
      roughness: 0.05,
      metalness: 0,
      clearcoat: 1,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  };
}

export function disposeMaterials(materials: Materials) {
  for (const material of Object.values(materials)) {
    const { map } = material as THREE.MeshStandardMaterial;
    map?.dispose();
    material.dispose();
  }
}
