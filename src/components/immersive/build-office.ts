import { CORRIDOR_HALF, CUBICLE, DEPARTMENT_LIST, DIRECTORY, MANAGER, MEETING, OFFICE, SEAT_Z, type Department } from "@/lib/immersive/office-config";
import { Kit } from "./kit";
import { seeded, type MaterialName } from "./materials";

type Office = Kit<MaterialName>;
const { halfWidth: W, front: F, back: B, height: H } = OFFICE;

/** Everything in the office that never moves. The ceiling is separate because the overview hides it. */
export function buildOffice() {
  const room: Office = new Kit();
  shell(room);
  reception(room);
  for (const department of DEPARTMENT_LIST) cubicle(room, department);
  manager(room);
  meeting(room);
  const ceiling: Office = new Kit();
  overhead(ceiling);
  return { room: room.merge(), ceiling: ceiling.merge() };
}

function shell(k: Office) {
  const depth = F - B;
  const mid = (F + B) / 2;
  k.box("floor", [W * 2, 0.1, depth], [0, -0.05, mid]);
  // Rear and front walls.
  k.box("partition", [W * 2 + 0.4, H, 0.2], [0, H / 2, B - 0.1]);
  k.box("wall", [W * 2 + 0.4, H, 0.2], [0, H / 2, F + 0.1]);
  // Side walls are windows between a sill and a header.
  for (const side of [-1, 1]) {
    const x = side * (W + 0.1);
    k.box("wall", [0.2, 1, depth], [x, 0.5, mid]);
    k.box("wall", [0.2, H - 2.95, depth], [x, (H + 2.95) / 2, mid]);
    k.box("sky", [0.02, 2.2, depth], [side * (W + 0.32), 2, mid]);
    k.box("wood", [0.32, 0.05, depth], [side * (W - 0.06), 1.02, mid]);
    for (let z = B; z <= F; z += 1.625) k.box("charcoal", [0.1, 1.95, z === B || z === F ? 0.3 : 0.07], [x, 1.975, z]);
    k.box("charcoal", [0.1, 0.06, depth], [x, 2.42, mid]);
    // Half-raised blinds.
    for (let z = B + 0.8125; z < F; z += 1.625)
      for (let i = 0; i < 7; i += 1) k.box("white", [0.05, 0.012, 1.46], [side * (W - 0.02), 2.9 - i * 0.055, z], [0, 0, side * 0.45]);
  }
  k.box("charcoal", [W * 2, 0.12, 0.04], [0, 0.06, B + 0.02]);
  // Carpet runner along the corridor, with a border.
  k.box("carpet", [4.4, 0.02, 15.4], [0, 0.005, -3.6]);
  for (const x of [-2.24, 2.24]) k.box("charcoal", [0.05, 0.024, 15.4], [x, 0.006, -3.6]);
  // Slatted timber on both sides of the operations wall.
  for (const side of [-1, 1]) for (let i = 0; i < 9; i += 1) k.soft("slat", [0.09, 3.1, 0.07], [side * (3.75 + i * 0.16), 1.6, B + 0.05], 0.01);
  k.soft("plastic", [6.75, 3.0, 0.1], [0, 2, B + 0.06], 0.03);
  k.box("wood", [6.9, 0.5, 0.45], [0, 0.25, B + 0.25]);
  // Framed prints on the front wall, seen on the way back.
  for (const x of [-6.6, -3.6, -0.6]) k.soft("wood", [2.56, 1.76, 0.06], [x, 1.85, F - 0.03], 0.012);
  plant(k, -4.35, -14.3, 1.25, 3);
  plant(k, 4.35, -14.3, 1.25, 4);
}

function reception(k: Office) {
  // Brand wall. The logo itself is a texture, drawn elsewhere.
  k.box("partition", [7.1, H, 0.18], [-7.45, H / 2, 4.4]);
  for (let i = 0; i < 13; i += 1) k.soft("slat", [0.09, H - 0.1, 0.07], [-10.85 + i * 0.16, H / 2, 4.52], 0.01);
  k.box("warmLight", [4.5, 0.03, 0.03], [-6.35, 3.2, 4.53]);
  k.box("warmLight", [7.2, 0.025, 0.025], [0, H - 0.8, 4.56]);
  acoustic(k, -7.45, 4.4 - 0.12, "inventoryDark");
  // Glass screen on the right, in a dark frame.
  k.box("glass", [7.1, H - 0.2, 0.05], [7.45, H / 2, 4.4]);
  for (const x of [3.93, 5.7, 7.45, 9.2, 10.95]) k.box("charcoal", [0.06, H, 0.09], [x, H / 2, 4.4]);
  for (const y of [0.05, 2.3, H - 0.05]) k.box("charcoal", [7.1, 0.07, 0.09], [7.45, y, 4.4]);
  // Gate over the corridor.
  k.box("partition", [7.8, 0.75, 0.22], [0, H - 0.375, 4.4]);
  k.box("wood", [7.8, 0.05, 0.3], [0, H - 0.77, 4.4]);
  for (const side of [-1, 1]) k.box("partition", [0.14, H, 0.24], [side * CORRIDOR_HALF, H / 2, 4.4]);

  // Reception desk.
  k.at([-6.6, 0, 7.1], 0, () => {
    k.soft("partition", [3.3, 1.02, 0.62], [0, 0.52, 0], 0.05);
    for (let i = 0; i < 20; i += 1) k.soft("slat", [0.1, 0.86, 0.05], [-1.52 + i * 0.16, 0.5, 0.33], 0.01);
    k.soft("white", [3.5, 0.06, 0.86], [0, 1.07, 0.02], 0.025);
    k.box("warmLight", [3.1, 0.02, 0.02], [0, 0.985, 0.38]);
    monitor(k, -0.7, 1.1, -0.1, Math.PI, 0.6);
    k.soft("paper", [0.3, 0.05, 0.22], [0.55, 1.12, 0.05], 0.01);
    k.tube("charcoal", 0.05, 0.02, [1.2, 1.11, 0.1]);
    k.ball("metal", 0.045, [1.2, 1.13, 0.1], [1, 0.8, 1]);
    flowers(k, 0.05, 1.1, 0);
  });
  chair(k, -6.9, 6.25, 0, "fabric");

  // Directory stand.
  k.at([DIRECTORY.x, 0, DIRECTORY.z], 0, () => {
    k.soft("charcoal", [0.95, 0.06, 0.5], [0, 0.03, 0], 0.02);
    k.soft("charcoal", [0.9, 1.8, 0.09], [0, 0.98, 0], 0.03);
  });

  // Waiting corner.
  k.soft("rug", [4.2, 0.03, 4], [8.6, 0.012, 7.6], 0.01);
  k.at([9.9, 0, 7.6], -Math.PI / 2, () => {
    k.soft("cream", [2.5, 0.26, 0.86], [0, 0.29, 0], 0.09);
    k.soft("cream", [2.5, 0.55, 0.24], [0, 0.56, -0.36], 0.1);
    for (const s of [-1, 1]) {
      k.soft("cream", [0.2, 0.34, 0.86], [s * 1.2, 0.5, 0], 0.08);
      k.soft("cream", [1.06, 0.16, 0.64], [s * 0.55, 0.46, 0.06], 0.07);
      for (const z of [-0.3, 0.32]) k.tube("wood", 0.025, 0.16, [s * 1.05, 0.08, z]);
    }
    k.soft("procurement", [0.4, 0.36, 0.13], [-0.8, 0.66, -0.12], 0.06, [-0.25, 0.15, 0]);
    k.soft("inventory", [0.36, 0.33, 0.13], [0.78, 0.65, -0.12], 0.06, [-0.25, -0.2, 0]);
  });
  k.at([7.9, 0, 7.6], 0, () => {
    k.soft("wood", [0.78, 0.05, 1.2], [0, 0.39, 0], 0.02);
    for (const x of [-0.3, 0.3]) for (const z of [-0.5, 0.5]) k.tube("charcoal", 0.018, 0.37, [x, 0.185, z]);
    k.soft("paper", [0.24, 0.03, 0.32], [-0.1, 0.43, 0.2], 0.008, [0, 0.3, 0]);
    mug(k, 0.15, 0.415, -0.25, "finance");
  });
  floorLamp(k, 10.3, 9.5);
  plant(k, -10.3, 10.3, 1.4, 1);
  plant(k, 10.3, 10.3, 1.1, 2);
  plant(k, -3.3, 5.0, 1.1, 5);
  plant(k, 10.3, 5.1, 1.3, 6);
}

function cubicle(k: Office, { role, x, z, side }: Department) {
  const dark = `${role}Dark` as const;
  k.at([x, 0, z], 0, () => {
    k.soft("carpet", [6.7, 0.03, 5.6], [0, 0.012, 0], 0.01);
    k.soft(role, [6.7, 0.034, 0.05], [0, 0.012, 2.82], 0.01);
    // Back wall: painted, with a timber section on the outer side and a lit top edge.
    k.box("partition", [7, CUBICLE.wallHeight, 0.14], [0, CUBICLE.wallHeight / 2, CUBICLE.wallZ]);
    k.box(dark, [4.2, CUBICLE.wallHeight - 0.1, 0.03], [-side * 1.4, CUBICLE.wallHeight / 2, CUBICLE.wallZ + 0.085]);
    for (let i = 0; i < 17; i += 1) k.soft("slat", [0.09, CUBICLE.wallHeight - 0.1, 0.05], [side * (0.82 + i * 0.16), CUBICLE.wallHeight / 2, CUBICLE.wallZ + 0.1], 0.01);
    k.box("charcoal", [7.04, 0.06, 0.2], [0, CUBICLE.wallHeight + 0.02, CUBICLE.wallZ]);
    // Frame around the wall display.
    k.soft("plastic", [2.86, 1.72, 0.07], [-side * 1.75, 1.75, CUBICLE.wallZ + 0.13], 0.03);
    // The next cubicle looks at the back of this wall, so it gets felt panels.
    if (role !== "verification") acoustic(k, 0, CUBICLE.wallZ - 0.1, dark);
    // Frame around the agent's own live screen, on the timber.
    k.soft("plastic", [1.72, 1.06, 0.06], [side * 2.14, 1.78, CUBICLE.wallZ + 0.16], 0.025);
    // Shelf under the wall display.
    k.soft("wood", [2.7, 0.05, 0.28], [-side * 1.75, 0.6, CUBICLE.wallZ + 0.24], 0.015);
    k.box("charcoal", [2.5, 0.03, 0.2], [-side * 1.75, 0.565, CUBICLE.wallZ + 0.2]);
    const books: MaterialName[] = [role, "cream", dark, "white", role, "charcoal"];
    books.forEach((color, i) => k.soft(color, [0.05 + (i % 3) * 0.012, 0.2 + ((i * 5) % 4) * 0.022, 0.17], [-side * 2.75 + i * 0.072, 0.735 + ((i * 5) % 4) * 0.011, CUBICLE.wallZ + 0.22], 0.006));
    smallPlant(k, -side * 1.0, 0.625, CUBICLE.wallZ + 0.24);
    k.soft("cardboard", [0.3, 0.16, 0.2], [-side * 1.55, 0.705, CUBICLE.wallZ + 0.22], 0.01);
    // Glass beside the corridor.
    k.box("glass", [0.03, 2.2, 2.1], [-side * 3.5, 1.12, -1.85]);
    k.box("charcoal", [0.06, 0.05, 2.16], [-side * 3.5, 2.25, -1.85]);
    k.box("charcoal", [0.06, 0.05, 2.16], [-side * 3.5, 0.03, -1.85]);
    k.box("charcoal", [0.07, 2.27, 0.07], [-side * 3.5, 1.135, -0.8]);
    k.box(role, [0.034, 0.12, 2.06], [-side * 3.5, 1.45, -1.85]);
    // Sign post over the corridor.
    k.box("charcoal", [0.05, 0.5, 0.05], [-side * 3.5, 2.5, -0.8]);
    k.soft("charcoal", [1.5, 0.4, 0.07], [-side * 4.2, 2.72, -0.8], 0.03);
    k.box(role, [1.5, 0.035, 0.074], [-side * 4.2, 2.51, -0.8]);

    desk(k, role, side);
    chair(k, 0, SEAT_Z, 0, dark);
    if (role === "inventory") inventoryProps(k, side);
    else storage(k, side, role);
    if (role === "procurement") procurementProps(k, side);
    if (role === "finance") financeProps(k, side);
    if (role === "operations") operationsProps(k, side);
    if (role === "verification") verificationProps(k, side);
  });
}

function desk(k: Office, role: Department["role"], side: number) {
  k.soft("wood", [2.6, 0.05, 0.86], [0, 0.735, 0.42], 0.015);
  k.soft(role, [2.6, 0.012, 0.012], [0, 0.735, 0.855], 0.005);
  for (const s of [-1, 1]) {
    k.soft("charcoal", [0.05, 0.71, 0.74], [s * 1.2, 0.355, 0.42], 0.01);
    k.box("charcoal", [0.09, 0.03, 0.8], [s * 1.2, 0.015, 0.42]);
  }
  // Modesty panel with a cable tray behind it.
  k.soft("partition", [2.3, 0.42, 0.03], [0, 0.48, 0.78], 0.01);
  k.box("charcoal", [2.2, 0.05, 0.12], [0, 0.66, 0.66]);
  for (const s of [-1, 1]) monitor(k, s * 0.76, 0.76, 0.46, Math.PI + s * 0.42, 0.62);
  // Keyboard, mouse and mat, on the agent's side.
  k.soft("charcoal", [0.72, 0.008, 0.28], [0.06, 0.764, 0.14], 0.004);
  k.soft("plastic", [0.44, 0.022, 0.15], [0, 0.776, 0.12], 0.008);
  for (let row = 0; row < 4; row += 1) for (let i = 0; i < 12; i += 1) k.box("fabric", [0.027, 0.008, 0.025], [-0.182 + i * 0.033, 0.79, 0.072 + row * 0.032]);
  k.soft("white", [0.062, 0.03, 0.1], [0.33, 0.782, 0.12], 0.014);
  mug(k, -side * 1.18, 0.76, 0.16, role);
  // On the window side, so it never stands between a visitor and the agent.
  deskLamp(k, side * 1.13, 0.76, 0.66, role);
  k.soft("paper", [0.21, 0.012, 0.29], [-0.86, 0.768, 0.12], 0.003, [0, 0.2, 0]);
  // Pens and a note, on the visitor's edge.
  k.tube("charcoal", 0.034, 0.1, [side * 0.92, 0.81, 0.72]);
  [role, "red", "metal"].forEach((c, i) => k.tube(c as MaterialName, 0.004, 0.16, [side * 0.92 + (i - 1) * 0.014, 0.87, 0.72], [0.12 * (i - 1), 0, 0.14 * (1 - i)], 0.004, 6));
  if (role === "operations") {
    // Operations watches a third screen, above the one on the window side.
    k.at([side * 0.76, 1.17, 0.46], Math.PI + side * 0.42, () => {
      k.box("metal", [0.045, 0.3, 0.03], [0, 0.0, -0.075]);
      k.soft("plastic", [0.655, 0.407, 0.035], [0, 0.326, -0.02], 0.012);
    });
  }
}

/** Felt panels that quieten a room and break up a plain wall. */
function acoustic(k: Office, x: number, z: number, accent: MaterialName) {
  for (let i = 0; i < 6; i += 1) for (let j = 0; j < 2; j += 1) k.soft((i + j * 2) % 5 === 1 ? accent : (i + j) % 2 ? "felt" : "fabric", [0.98, 0.98, 0.05], [x - 2.6 + i * 1.04, 0.95 + j * 1.04, z], 0.015);
}

/** Screen glass is added separately, because it shows live data. */
function monitor(k: Office, x: number, y: number, z: number, turn: number, width: number) {
  k.at([x, y, z], turn, () => {
    const h = width * 0.6;
    k.soft("charcoal", [0.26, 0.014, 0.18], [0, 0.007, -0.05], 0.006);
    k.box("metal", [0.05, 0.2, 0.03], [0, 0.1, -0.07]);
    k.soft("plastic", [width + 0.035, h + 0.035, 0.035], [0, 0.14 + h / 2, -0.02], 0.012);
    k.soft("charcoal", [width * 0.5, h * 0.5, 0.03], [0, 0.14 + h / 2, -0.045], 0.012);
  });
}

function chair(k: Office, x: number, z: number, turn: number, seat: MaterialName) {
  k.at([x, 0, z], turn, () => {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      k.box("charcoal", [0.045, 0.03, 0.3], [Math.sin(a) * 0.15, 0.075, Math.cos(a) * 0.15], [0, a, 0]);
      k.ball("plastic", 0.032, [Math.sin(a) * 0.29, 0.032, Math.cos(a) * 0.29]);
    }
    k.tube("metal", 0.026, 0.34, [0, 0.25, 0]);
    k.soft(seat, [0.52, 0.09, 0.5], [0, 0.45, 0], 0.04);
    k.box("charcoal", [0.06, 0.34, 0.03], [0, 0.6, -0.29]);
    k.soft(seat, [0.48, 0.62, 0.08], [0, 0.9, -0.29], 0.04, [-0.08, 0, 0]);
    for (const s of [-1, 1]) {
      k.box("charcoal", [0.03, 0.2, 0.03], [s * 0.3, 0.55, -0.05]);
      k.soft("charcoal", [0.06, 0.03, 0.26], [s * 0.3, 0.66, -0.02], 0.012);
    }
  });
}

/** Low cabinets under the window, with the department's things on top. */
function storage(k: Office, side: number, role: Department["role"]) {
  k.soft("white", [0.5, 0.8, 4.2], [side * 3.2, 0.42, 0], 0.02);
  k.soft("wood", [0.54, 0.04, 4.24], [side * 3.2, 0.84, 0], 0.012);
  for (let i = 0; i < 6; i += 1) {
    k.soft("white", [0.02, 0.7, 0.66], [side * 2.945, 0.42, -1.75 + i * 0.7], 0.008);
    k.soft(role, [0.02, 0.02, 0.16], [side * 2.925, 0.68, -1.75 + i * 0.7], 0.006);
  }
  smallPlant(k, side * 3.2, 0.86, 1.85);
}

function inventoryProps(k: Office, side: number) {
  const random = seeded(11);
  const x = side * 3.2;
  for (const z of [-2.15, -0.72, 0.72, 2.15]) for (const dx of [-0.22, 0.22]) k.box("charcoal", [0.045, 2.25, 0.045], [x + dx, 1.125, z]);
  for (const y of [0.16, 0.86, 1.56, 2.22]) {
    k.box("inventory", [0.5, 0.05, 4.35], [x, y, 0]);
    k.box("wood", [0.48, 0.02, 4.3], [x, y + 0.035, 0]);
  }
  for (const y of [0.205, 0.905, 1.605])
    for (let z = -1.95; z < 2.0; ) {
      const w = 0.26 + random() * 0.24;
      const h = 0.2 + random() * 0.26;
      if (Math.abs(((z + w / 2 + 2.15) % 1.435) - 0.72) < 0.66 && random() > 0.12) {
        const wide = 0.32 + random() * 0.08;
        k.soft("cardboard", [wide, h, w], [x, y + h / 2, z + w / 2], 0.012);
        k.box("cream", [wide + 0.004, h + 0.004, 0.045], [x, y + h / 2, z + w / 2]);
        k.box("paper", [0.004, 0.08, 0.11], [x - side * (wide / 2 + 0.003), y + h * 0.4, z + w * 0.3]);
      }
      z += w + 0.04;
    }
  // A pallet of parcels beside the desk, and a scanner on it.
  k.at([side * 1.95, 0, 1.75], 0.12, () => {
    for (const dz of [-0.28, 0, 0.28]) k.box("wood", [0.8, 0.09, 0.09], [0, 0.06, dz]);
    k.box("wood", [0.8, 0.03, 0.7], [0, 0.12, 0]);
    k.soft("cardboard", [0.42, 0.36, 0.4], [-0.17, 0.32, 0.08], 0.012);
    k.soft("cardboard", [0.3, 0.26, 0.34], [0.22, 0.27, -0.08], 0.012);
    k.soft("cardboard", [0.3, 0.24, 0.28], [-0.15, 0.62, 0.06], 0.012);
    k.box("cream", [0.424, 0.364, 0.05], [-0.17, 0.32, 0.08]);
  });
  k.at([0.95, 0.76, 0.16], 0.5, () => {
    k.soft("inventory", [0.06, 0.13, 0.05], [0, 0.065, 0], 0.015, [0.3, 0, 0]);
    k.soft("plastic", [0.07, 0.055, 0.16], [0, 0.145, 0.03], 0.015);
  });
}

function procurementProps(k: Office, side: number) {
  // A globe, a model lorry and samples from suppliers.
  k.tube("charcoal", 0.09, 0.02, [side * 3.2, 0.87, -1.6]);
  k.tube("metal", 0.012, 0.1, [side * 3.2, 0.92, -1.6]);
  k.ball("procurement", 0.16, [side * 3.2, 1.12, -1.6]);
  for (const [a, b, r] of [[0.5, 0.3, 0.09], [2.4, 0.1, 0.075], [4.2, 0.4, 0.08], [5.4, -0.3, 0.06]] as const)
    k.ball("leaf", r, [side * 3.2 + Math.cos(a) * Math.cos(b) * 0.098, 1.12 + Math.sin(b) * 0.12, -1.6 + Math.sin(a) * Math.cos(b) * 0.098]);
  k.at([side * 3.2, 0.86, -0.4], 0, () => {
    k.soft("white", [0.22, 0.26, 0.5], [0, 0.19, -0.1], 0.02);
    k.soft("procurement", [0.21, 0.19, 0.18], [0, 0.15, 0.26], 0.03);
    k.box("plastic", [0.18, 0.07, 0.01], [0, 0.19, 0.35]);
    for (const z of [-0.25, 0.24]) for (const s of [-1, 1]) k.tube("plastic", 0.05, 0.04, [s * 0.1, 0.05, z], [0, 0, Math.PI / 2]);
  });
  binders(k, side * 3.2, 0.86, 0.75, ["procurement", "white", "charcoal", "procurement", "cream"]);
  k.soft("cardboard", [0.45, 0.4, 0.45], [side * 2.2, 0.23, 1.9], 0.012, [0, 0.3, 0]);
  k.soft("cardboard", [0.34, 0.28, 0.34], [side * 2.2, 0.57, 1.9], 0.012, [0, 0.05, 0]);
  k.soft("charcoal", [0.24, 0.02, 0.32], [0.9, 0.77, 0.14], 0.006, [0, -0.2, 0]);
  k.soft("paper", [0.2, 0.006, 0.27], [0.9, 0.783, 0.14], 0.002, [0, -0.2, 0]);
}

function financeProps(k: Office, side: number) {
  // A safe, a coin stack and a calculator.
  k.at([side * 2.25, 0, 1.95], side * -0.5, () => {
    k.soft("charcoal", [0.66, 0.78, 0.6], [0, 0.42, 0], 0.03);
    k.soft("finance", [0.54, 0.64, 0.03], [0, 0.42, 0.3], 0.02);
    k.tube("metal", 0.09, 0.03, [0.05, 0.46, 0.33], [Math.PI / 2, 0, 0], 0.09, 24);
    for (let i = 0; i < 3; i += 1) k.box("metal", [0.025, 0.22, 0.02], [0.05, 0.46, 0.355], [0, 0, (i * Math.PI) / 3]);
    k.box("metal", [0.03, 0.14, 0.03], [-0.19, 0.42, 0.33]);
  });
  [5, 8, 11, 7].forEach((n, i) => k.tube("inventory", 0.035, n * 0.014, [side * 3.15, 0.86 + n * 0.007, -1.7 + i * 0.09], undefined, 0.035, 18));
  binders(k, side * 3.2, 0.86, -0.7, ["finance", "charcoal", "finance", "white", "finance", "charcoal"]);
  k.soft("plastic", [0.12, 0.02, 0.18], [0.92, 0.77, 0.15], 0.006);
  for (let r = 0; r < 4; r += 1) for (let c = 0; c < 3; c += 1) k.box("white", [0.024, 0.01, 0.022], [0.888 + c * 0.032, 0.782, 0.12 + r * 0.032]);
  k.box("finance", [0.09, 0.006, 0.03], [0.92, 0.781, 0.082]);
  frame(k, side * 3.2, 0.86, 0.7);
}

function operationsProps(k: Office, side: number) {
  // Outgoing parcels, a radio and a safety cone.
  k.at([side * 2.1, 0, 1.85], -0.15 * side, () => {
    k.box("charcoal", [0.72, 0.05, 0.5], [0, 0.16, 0]);
    for (const x of [-0.28, 0.28]) for (const z of [-0.18, 0.18]) k.ball("plastic", 0.055, [x, 0.06, z]);
    k.tube("operations", 0.018, 0.95, [-0.36, 0.62, -0.2]);
    k.tube("operations", 0.018, 0.95, [-0.36, 0.62, 0.2]);
    k.tube("operations", 0.018, 0.42, [-0.36, 1.09, 0], [Math.PI / 2, 0, 0]);
    k.soft("cardboard", [0.4, 0.3, 0.38], [0.02, 0.34, 0], 0.012);
    k.soft("cardboard", [0.3, 0.22, 0.3], [0.02, 0.6, 0.02], 0.012, [0, 0.2, 0]);
  });
  k.box("operations", [0.3, 0.02, 0.3], [side * 3.2, 0.87, -1.7]);
  k.tube("operations", 0.11, 0.34, [side * 3.2, 1.05, -1.7], undefined, 0.025);
  k.tube("white", 0.075, 0.07, [side * 3.2, 1.06, -1.7], undefined, 0.06);
  k.soft("plastic", [0.16, 0.2, 0.36], [side * 3.2, 0.96, -0.6], 0.03);
  k.tube("metal", 0.006, 0.34, [side * 3.2, 1.2, -0.74]);
  binders(k, side * 3.2, 0.86, 0.5, ["operations", "white", "charcoal", "operations"]);
}

function verificationProps(k: Office, side: number) {
  // Audit archive boxes, a balance scale and a large magnifying glass.
  for (let i = 0; i < 3; i += 1) {
    k.soft("verificationDark", [0.36, 0.26, 0.4], [side * 3.2, 1.0, -1.7 + i * 0.44], 0.015);
    k.box("paper", [0.004, 0.1, 0.18], [side * 3.018, 1.0, -1.7 + i * 0.44]);
  }
  k.at([side * 3.2, 0.86, 0.15], Math.PI / 2, () => {
    k.tube("charcoal", 0.09, 0.03, [0, 0.015, 0]);
    k.tube("inventory", 0.012, 0.4, [0, 0.22, 0]);
    k.box("inventory", [0.46, 0.014, 0.014], [0, 0.41, 0]);
    for (const s of [-1, 1]) {
      k.tube("metal", 0.003, 0.2, [s * 0.22, 0.31, 0]);
      k.tube("inventory", 0.05, 0.025, [s * 0.22, 0.2, 0], undefined, 0.085);
    }
  });
  binders(k, side * 3.2, 0.86, 0.85, ["verification", "charcoal", "verification", "white"]);
  k.at([0.94, 0.79, 0.16], 0.6, () => {
    k.tube("verification", 0.07, 0.014, [0, 0, 0], undefined, 0.07, 24);
    k.tube("glass", 0.058, 0.018, [0, 0, 0], undefined, 0.058, 24);
    k.tube("charcoal", 0.012, 0.13, [0, 0, 0.13], [Math.PI / 2, 0, 0]);
  });
  // Filing cabinet.
  k.at([side * 2.25, 0, 1.95], 0, () => {
    k.soft("charcoal", [0.5, 1.05, 0.55], [0, 0.53, 0], 0.02);
    for (let i = 0; i < 3; i += 1) {
      k.soft("verificationDark", [0.45, 0.31, 0.02], [0, 0.2 + i * 0.335, 0.28], 0.01);
      k.soft("metal", [0.14, 0.02, 0.03], [0, 0.26 + i * 0.335, 0.3], 0.008);
    }
  });
}

function manager(k: Office) {
  k.at([MANAGER.x, 0, MANAGER.z], 0, () => {
    k.soft("rug", [5.4, 0.03, 3.9], [0, 0.02, 0.5], 0.01);
    k.soft("partition", [3.3, 0.86, 0.6], [0, 0.44, -0.05], 0.05);
    for (let i = 0; i < 20; i += 1) k.soft("slat", [0.1, 0.74, 0.04], [-1.52 + i * 0.16, 0.42, 0.26], 0.01);
    k.soft("wood", [3.5, 0.05, 0.95], [0, 0.885, 0], 0.02);
    k.box("warmLight", [3.1, 0.018, 0.018], [0, 0.85, 0.44]);
    // Sloped console face for the live panel.
    k.soft("plastic", [1.95, 0.05, 0.68], [0, 1.09, -0.06], 0.02, [0.62, 0, 0]);
    k.soft("charcoal", [1.7, 0.3, 0.12], [0, 1.0, -0.2], 0.02);
    // The big red button.
    k.tube("charcoal", 0.17, 0.05, [1.32, 0.935, 0.14], undefined, 0.16, 28);
    k.tube("inventory", 0.145, 0.02, [1.32, 0.965, 0.14], undefined, 0.145, 28);
    k.ball("red", 0.115, [1.32, 0.975, 0.14], [1, 0.62, 1]);
    mug(k, -1.45, 0.91, 0.16, "operations");
    k.soft("paper", [0.24, 0.02, 0.32], [-1.2, 0.92, 0.1], 0.004, [0, 0.25, 0]);
    smallPlant(k, -1.5, 0.91, -0.22);
  });
}

function meeting(k: Office) {
  k.at([MEETING.x, 0, MEETING.z], 0, () => {
    k.soft("carpet", [6.7, 0.03, 5.6], [0, 0.012, 0], 0.01);
    k.box("partition", [7, CUBICLE.wallHeight, 0.14], [0, CUBICLE.wallHeight / 2, CUBICLE.wallZ]);
    k.box("charcoal", [7.04, 0.06, 0.2], [0, CUBICLE.wallHeight + 0.02, CUBICLE.wallZ]);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i += 1) k.soft("slat", [0.09, CUBICLE.wallHeight - 0.1, 0.05], [s * (2.45 + i * 0.16), CUBICLE.wallHeight / 2, CUBICLE.wallZ + 0.1], 0.01);
    k.soft("plastic", [4.2, 1.98, 0.07], [0, 1.75, CUBICLE.wallZ + 0.12], 0.03);
    k.box("glass", [0.03, 2.2, 2.1], [-3.5, 1.12, -1.85]);
    k.box("charcoal", [0.06, 0.05, 2.16], [-3.5, 2.25, -1.85]);
    k.box("charcoal", [0.06, 0.05, 2.16], [-3.5, 0.03, -1.85]);
    k.box("charcoal", [0.07, 2.27, 0.07], [-3.5, 1.135, -0.8]);
    k.soft("wood", [2.9, 0.06, 1.15], [0, 0.735, 0.4], 0.03);
    for (const s of [-1, 1]) k.soft("charcoal", [0.1, 0.7, 0.7], [s * 0.95, 0.35, 0.4], 0.02);
    for (const x of [-0.85, 0.05, 0.95]) {
      chair(k, x, -0.45, 0, "fabric");
      chair(k, x, 1.28, Math.PI, "fabric");
    }
    flowers(k, 0, 0.765, 0.4);
    mug(k, -0.8, 0.765, 0.2, "procurement");
    mug(k, 0.9, 0.765, 0.65, "verification");
    k.soft("paper", [0.21, 0.01, 0.29], [0.6, 0.77, 0.25], 0.003, [0, -0.3, 0]);
    k.soft("plastic", [0.2, 0.035, 0.2], [-0.35, 0.78, 0.5], 0.03);
  });
}

function overhead(k: Office) {
  const mid = (F + B) / 2;
  k.box("ceiling", [W * 2 + 0.4, 0.1, F - B + 0.4], [0, H + 0.05, mid]);
  for (let x = -10; x <= 10; x += 2.5) k.box("wall", [0.03, 0.02, F - B], [x, H - 0.005, mid]);
  for (let z = B + 1; z < F; z += 2) k.box("wall", [W * 2, 0.02, 0.03], [0, H - 0.005, z]);
  const panel = (x: number, z: number, w: number, d: number) => {
    k.box("charcoal", [w + 0.08, 0.05, d + 0.08], [x, H - 0.02, z]);
    k.box("panel", [w, 0.02, d], [x, H - 0.045, z]);
  };
  for (const z of [1.4, -4.6, -10.6]) for (const s of [-1, 1]) panel(s * 7.4, z, 2.6, 0.5);
  // Two light lines lead down the corridor.
  for (const s of [-1, 1]) panel(s * 1.5, -4.4, 0.12, 15);
  for (const x of [-7, 0, 7]) panel(x, 7.8, 2.4, 0.5);
  // Timber beams.
  for (let z = -13; z < 4; z += 3) k.box("wood", [7.6, 0.16, 0.14], [0, H - 0.09, z]);
  // Pendant lamps over the waiting corner and the meeting table.
  for (const [x, z] of [[7.9, 7.6], [6.8, -10.2], [8, -10.2]] as const) {
    k.tube("charcoal", 0.006, 1.15, [x, H - 0.57, z]);
    k.tube("charcoal", 0.2, 0.2, [x, H - 1.2, z], undefined, 0.06, 24);
    k.ball("warmLight", 0.075, [x, H - 1.3, z]);
  }
}

function plant(k: Office, x: number, z: number, size: number, seed: number) {
  const random = seeded(seed);
  k.at([x, 0, z], 0, () => {
    k.tube("white", 0.17, 0.42, [0, 0.21, 0], undefined, 0.23, 24);
    k.tube("soil", 0.2, 0.02, [0, 0.415, 0], undefined, 0.2, 20);
    for (let i = 0; i < 22; i += 1) {
      const a = i * 2.4 + random();
      const lean = 0.25 + random() * 0.75;
      const length = size * (0.42 + random() * 0.4);
      const reach = Math.sin(lean) * length;
      const y = 0.42 + Math.cos(lean) * length;
      k.tube("leafDark", 0.007, length, [Math.sin(a) * reach * 0.5, (0.42 + y) / 2, Math.cos(a) * reach * 0.5], [lean * Math.cos(a), 0, -lean * Math.sin(a)], 0.004, 5);
      const leaf: [number, number, number] = [Math.sin(a) * reach, y, Math.cos(a) * reach];
      k.ball(i % 3 ? "leaf" : "leafDark", 0.12, leaf, [0.75 + random() * 0.4, 0.28, 0.75 + random() * 0.4]);
    }
  });
}

function smallPlant(k: Office, x: number, y: number, z: number) {
  k.tube("white", 0.055, 0.1, [x, y + 0.05, z], undefined, 0.07);
  for (let i = 0; i < 9; i += 1) {
    const a = i * 2.4;
    k.ball(i % 2 ? "leaf" : "leafDark", 0.055, [x + Math.sin(a) * 0.06, y + 0.14 + (i % 3) * 0.035, z + Math.cos(a) * 0.06], [1, 0.6, 1]);
  }
}

function flowers(k: Office, x: number, y: number, z: number) {
  k.tube("procurementDark", 0.05, 0.16, [x, y + 0.08, z], undefined, 0.035);
  for (let i = 0; i < 7; i += 1) {
    const a = i * 0.9;
    k.tube("leafDark", 0.004, 0.18, [x + Math.sin(a) * 0.03, y + 0.23, z + Math.cos(a) * 0.03], [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3], 0.004, 5);
    k.ball(i % 2 ? "inventory" : "white", 0.03, [x + Math.sin(a) * 0.07, y + 0.32 + (i % 3) * 0.02, z + Math.cos(a) * 0.07]);
  }
}

function mug(k: Office, x: number, y: number, z: number, color: MaterialName) {
  k.tube(color, 0.036, 0.09, [x, y + 0.045, z], undefined, 0.04);
  k.tube("soil", 0.033, 0.002, [x, y + 0.087, z]);
  k.soft(color, [0.035, 0.05, 0.012], [x + 0.05, y + 0.047, z], 0.005);
}

function deskLamp(k: Office, x: number, y: number, z: number, color: MaterialName) {
  k.tube("charcoal", 0.07, 0.02, [x, y + 0.01, z]);
  k.tube("metal", 0.009, 0.36, [x, y + 0.19, z - 0.04], [-0.22, 0, 0]);
  k.tube("metal", 0.009, 0.26, [x, y + 0.42, z - 0.19], [-1.1, 0, 0]);
  k.tube(color, 0.075, 0.09, [x, y + 0.45, z - 0.32], undefined, 0.035);
  k.ball("warmLight", 0.035, [x, y + 0.415, z - 0.32]);
}

function floorLamp(k: Office, x: number, z: number) {
  k.tube("charcoal", 0.16, 0.03, [x, 0.015, z]);
  k.tube("metal", 0.012, 1.55, [x, 0.79, z]);
  k.tube("cream", 0.21, 0.28, [x, 1.65, z], undefined, 0.15, 24);
  k.ball("warmLight", 0.07, [x, 1.54, z]);
}

function binders(k: Office, x: number, y: number, z: number, colors: MaterialName[]) {
  colors.forEach((color, i) => {
    k.soft(color, [0.24, 0.31, 0.06], [x, y + 0.155, z + i * 0.066], 0.008);
    for (const s of [-1, 1]) k.box("paper", [0.004, 0.09, 0.035], [x + s * 0.121, y + 0.2, z + i * 0.066]);
  });
}

function frame(k: Office, x: number, y: number, z: number) {
  k.at([x, y, z], x > 0 ? -Math.PI / 2 : Math.PI / 2, () => {
    k.soft("wood", [0.26, 0.2, 0.02], [0, 0.11, 0], 0.006, [-0.15, 0, 0]);
    k.box("paper", [0.21, 0.15, 0.004], [0, 0.112, 0.011], [-0.15, 0, 0]);
    k.box("finance", [0.15, 0.03, 0.004], [0, 0.13, 0.014], [-0.15, 0, 0]);
  });
}
