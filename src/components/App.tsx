"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { BenchmarkReport } from "@/lib/benchmarks/types";
import { detectGraphics, type ViewMode } from "@/lib/immersive/settings";
import { Dashboard } from "./dashboard/Dashboard";
import { updateAddress, useSimulation } from "./dashboard/use-simulation";
import { Player } from "./immersive/player";
import { ViewSwitch } from "./ViewSwitch";

// The 3D code is only downloaded by browsers that will show it.
const ImmersiveOffice = dynamic(() => import("./immersive/ImmersiveOffice"), { ssr: false, loading: () => null });

type Device = { webgl: boolean; software: boolean; phone: boolean };
let device: Device | null = null;
const readDevice = () =>
  (device ??= { ...detectGraphics(), phone: window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768 });
const never = () => () => {};

interface Props {
  model: string | null;
  benchmark: BenchmarkReport | null;
  /** From the address. Null means the visitor has not chosen yet. */
  view: ViewMode | null;
}

/** Holds the one simulation and shows it as an office to walk through, an overview, or the dashboard. */
export function App({ model, benchmark, view }: Props) {
  const sim = useSimulation();
  const [player] = useState(() => new Player());
  const [chosen, setChosen] = useState<ViewMode | null>(view);
  const [broken, setBroken] = useState(false);
  const graphics = useSyncExternalStore<Device | null>(never, readDevice, () => null);
  const no3d = broken || graphics?.webgl === false;
  const mode: ViewMode = no3d && chosen ? "classic" : (chosen ?? "office");

  // In the office people walk between desks, so events are shown at half speed.
  const { setPace } = sim;
  useEffect(() => setPace(mode === "classic" ? 1 : 2), [mode, setPace]);

  const change = (next: ViewMode) => {
    setChosen(next);
    updateAddress({ view: next });
    window.scrollTo({ top: 0 });
  };

  if (mode === "classic")
    return (
      <>
        {no3d && (
          <p role="status" className="bg-ink px-4 py-2 text-center text-sm text-white">
            {broken ? "The 3D office stopped working in this browser" : "This browser cannot show 3D graphics"}, so here is the dashboard. Everything works the same.
          </p>
        )}
        <Dashboard sim={sim} model={model} benchmark={benchmark} views={no3d ? null : <ViewSwitch mode={mode} onChange={change} />} />
      </>
    );

  // Behind the welcome screen, phones wait to be asked before downloading the 3D office.
  const show3d = graphics?.webgl && !broken && (chosen !== null || !graphics.phone);
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#18263a] text-white">
      {show3d && (
        <Guard onError={() => setBroken(true)}>
          <ImmersiveOffice
            sim={sim}
            model={model}
            benchmark={benchmark}
            mode={mode}
            entered={chosen !== null}
            player={player}
            software={graphics.software}
            onMode={change}
            onBroken={() => setBroken(true)}
          />
        </Guard>
      )}
      {chosen === null && <Welcome phone={graphics?.phone ?? false} no3d={no3d} onChoose={change} />}
    </div>
  );
}

function Welcome({ phone, no3d, onChoose }: { phone: boolean; no3d: boolean; onChoose: (mode: ViewMode) => void }) {
  const dashboardFirst = phone || no3d;
  const primary = "rounded-md bg-chaos px-6 py-3 text-lg font-semibold text-white hover:bg-chaos-dark";
  const other = "rounded-md border border-white/40 px-5 py-3 font-medium text-white hover:border-white hover:bg-white/10";
  return (
    <main className="absolute inset-0 z-20 flex flex-col justify-end overflow-y-auto bg-[#0d1826]/55 p-6 sm:p-12 lg:p-16">
      <div className="max-w-2xl">
        <h1 className="text-5xl font-semibold tracking-tight sm:text-7xl">ChaosOffice</h1>
        <p className="mt-3 text-xl sm:text-2xl">Break the business. Watch AI rebuild it.</p>
        <p className="mt-4 max-w-xl text-white/85">
          Five AI agents run a small shop. You are the office manager. Cause a crisis, walk to any desk, and see what each agent really decides, does and gets wrong.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          {!no3d && !dashboardFirst && <button type="button" className={primary} onClick={() => onChoose("office")}>Walk into the office</button>}
          <button type="button" className={dashboardFirst ? primary : other} onClick={() => onChoose("classic")}>Open the dashboard</button>
          {!no3d && <button type="button" className={other} onClick={() => onChoose("overview")}>See it from above</button>}
          {!no3d && dashboardFirst && <button type="button" className={other} onClick={() => onChoose("office")}>Walk in 3D</button>}
        </div>
        <p className="mt-6 text-sm text-white/75">
          {dashboardFirst ? "The 3D office works best on a computer." : "Move with W A S D, look with the mouse, press E to use things."} Everything is simulated. No real money or messages.
        </p>
      </div>
    </main>
  );
}

/** If the 3D view fails, the dashboard takes over and the run carries on. */
class Guard extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("The 3D office failed", error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
