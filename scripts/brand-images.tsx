/** Draws the logo, cover and thumbnail from the app's own artwork: npm run brand */
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { Scene } from "@/components/office/scenes";
import { disrupt } from "@/lib/simulation/disruptions";
import { createInitialState } from "@/lib/simulation/seed";
import type { AgentRole } from "@/types/domain";
import React from "react";

const state = createInitialState();
disrupt(state, ["supplier_cancellation"]);
const room = (role: AgentRole, x: number, y: number, w: number, lit = false) => {
  const h = (w * 130) / 300;
  return (
    <g key={role} transform={`translate(${x} ${y})`}>
      <rect width={w} height={h} fill={lit ? "#ffe3b8" : "#e3e9ec"} />
      <g transform={`scale(${w / 300})`}><Inner role={role} lit={lit} /></g>
    </g>
  );
};
const Inner = ({ role, lit }: { role: AgentRole; lit: boolean }) => (
  <svg width="300" height="130" viewBox="0 0 300 130"><Scene role={role} business={state} working={lit} passed={null} /></svg>
);
const font = "Segoe UI, Arial, sans-serif";
const cover = (w: number, h: number, thumb = false) => {
  const bw = 1240, left = (1500 - bw) / 2, top = 420;
  const third = (bw - 40) / 3, half = (bw - 30) / 2;
  const h1 = (third * 130) / 300, h2 = (half * 130) / 300;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={w} height={h} viewBox={thumb ? "0 60 1500 844" : "0 0 1500 1000"}>
      <rect width="1500" height="1000" fill="#f4f6f4" />
      <text x={left} y="190" fontFamily={font} fontSize="104" fontWeight="700" fill="#17324d" letterSpacing="-3">Break the business.</text>
      <text x={left} y="308" fontFamily={font} fontSize="104" fontWeight="700" fill="#c2410c" letterSpacing="-3">Watch AI rebuild it.</text>
      <rect x={left + bw - 250} y={top - 50} width="250" height="54" rx="8" fill="#fff" stroke="#17324d" strokeWidth="4" />
      <text x={left + bw - 125} y={top - 14} textAnchor="middle" fontFamily={font} fontSize="28" fontWeight="700" fill="#17324d">ChaosOffice</text>
      <rect x={left} y={top} width={bw} height={30 + h1 + h2} rx="8" fill="#17324d" />
      {room("finance", left + 10, top + 10, third)}
      {room("verification", left + 20 + third, top + 10, third)}
      {room("procurement", left + 30 + 2 * third, top + 10, third, true)}
      {room("inventory", left + 10, top + 20 + h1, half)}
      {room("operations", left + 20 + half, top + 20 + h1, half)}
    </svg>
  );
};
const save = (node: React.ReactElement, file: string) => sharp(Buffer.from(renderToStaticMarkup(node))).png().toFile(file);
const logo = (
  <svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#17324d" /><path d="M8 25V9h9v5l-3 3 4 3-2 5z" fill="#f7f8f5" /><path d="M20 25l2-5-4-3 3-3v-3h4v14z" fill="#ff6b35" /></svg>
);
async function main() {
  await save(cover(1500, 1000), "docs/submission/images/cover.png");
  await save(cover(1280, 720, true), "docs/submission/images/thumbnail.png");
  await save(logo, "docs/submission/images/logo.png");
}
void main();
