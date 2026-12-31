"use client";

import { Canvas } from "@react-three/fiber";
import { List, MapPinned, RotateCcw, RotateCw, Scan, Settings as Gear, X, ZoomIn, ZoomOut } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { recordingName, type BenchmarkReport } from "@/lib/benchmarks/types";
import { SPAWN, TARGET_NAMES, VIEWPOINTS, type TargetId } from "@/lib/immersive/office-config";
import { loadSettings, saveSettings, type Quality, type Settings, type ViewMode } from "@/lib/immersive/settings";
import { agentVisuals, isBusy } from "@/lib/immersive/state-adapter";
import { shownHealth } from "@/lib/simulation/queries";
import type { RunRequest } from "@/lib/validation/run-request";
import { AGENT_ROLES, type AgentRole } from "@/types/domain";
import { Benchmarks } from "../benchmarks/Benchmarks";
import { ChaosPanel } from "../chaos/ChaosPanel";
import { describe, Feed } from "../dashboard/Feed";
import { Records } from "../dashboard/Records";
import { Results } from "../dashboard/Results";
import type { Simulation } from "../dashboard/use-simulation";
import { ACTOR_NAMES, displayMoney, OUTCOMES } from "../labels";
import { RunBadge } from "../RunBadge";
import { ViewSwitch } from "../ViewSwitch";
import { CameraRig } from "./CameraRig";
import { LabelPlacer, OverviewLabels, type LabelElements } from "./OverviewLabels";
import { AgentPanel } from "./hud/AgentPanel";
import { Minimap } from "./hud/Minimap";
import { Panel } from "./hud/Panel";
import { Controls, SettingsPanel } from "./hud/SettingsPanel";
import { TouchPad } from "./hud/TouchPad";
import { OfficeScene, type OfficeData } from "./OfficeScene";
import { PerformanceGuide } from "./PerformanceGuide";
import type { Player } from "./player";
import { OfficeSound } from "./sound";

const Effects = lazy(() => import("./Effects"));

type PanelId = TargetId | "settings" | "result";
const isAgent = (id: string): id is AgentRole => (AGENT_ROLES as readonly string[]).includes(id);
const DPR: Record<Quality, number> = { low: 1, medium: 1.5, high: 2 };
/** The camera stays at a desk at least this long while following the work. */
const FOLLOW_MS = 2200;

interface Props {
  sim: Simulation;
  model: string | null;
  benchmark: BenchmarkReport | null;
  mode: Exclude<ViewMode, "classic">;
  /** False behind the welcome screen. */
  entered: boolean;
  /** Open the crisis form on arrival. */
  openCrisis: boolean;
  player: Player;
  software: boolean;
  onMode: (mode: ViewMode) => void;
  onBroken: () => void;
}

export default function ImmersiveOffice({ sim, model, benchmark, mode, entered, openCrisis, player, software, onMode, onBroken }: Props) {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [measured, setMeasured] = useState<Quality>(software ? "low" : "medium");
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [target, setTarget] = useState<TargetId | null>(null);
  const [locked, setLocked] = useState(false);
  const [journey, setJourney] = useState(0);
  const [following, setFollowing] = useState(false);
  const [intro, setIntro] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [showFeed, setShowFeed] = useState(false);
  const [seenResult, setSeenResult] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  const [greeted, setGreeted] = useState(false);
  if (openCrisis && entered && !greeted) {
    setGreeted(true);
    setPanel("manager");
    setIntro(false);
  }
  const labels: LabelElements = useRef({});
  const overviewControl = useRef({ turn: 0, zoom: 1, reset: false });
  const pad = useRef({ forward: 0, right: 0 });
  const fps = useRef<HTMLSpanElement>(null);
  const relock = useRef(false);
  const stage = useRef<HTMLDivElement>(null);
  const quality = settings.quality === "auto" ? measured : settings.quality;
  const [touch] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  const running = sim.phase === "running" || sim.phase === "starting";
  const overview = mode === "overview";

  const data = useMemo<OfficeData>(() => {
    const finish = sim.events.findLast((e) => e.type === "run_finished");
    const outcome = finish?.type === "run_finished" ? finish.outcome : null;
    const agents = agentVisuals(sim.events, running);
    const last = sim.events.findLast((e) => describe(e) !== null);
    const row = last && describe(last);
    return {
      shop: sim.business,
      incident: sim.incident,
      outcome,
      running,
      agents,
      active: Object.values(agents).find((a) => isBusy(a.status))?.role ?? null,
      latest: row ? [row.title, row.body].filter(Boolean).join(": ") : null,
      events: sim.events,
      benchmark,
    };
  }, [benchmark, running, sim.business, sim.events, sim.incident]);

  const update = (change: Partial<Settings>) => {
    const next = { ...settings, ...change };
    setSettings(next);
    saveSettings(next);
  };

  const open = useCallback((id: PanelId) => {
    relock.current = document.pointerLockElement !== null;
    setPanel(id);
    setIntro(false);
  }, []);
  const close = () => {
    setPanel(null);
    // Give the mouse back to someone who was looking around with it.
    if (relock.current) void Promise.resolve(stage.current?.querySelector("canvas")?.requestPointerLock()).catch(() => {});
    relock.current = false;
  };
  const go = useCallback(
    (id: TargetId) => {
      relock.current = false;
      player.place(VIEWPOINTS[id]);
      setIntro(false);
      setPanel(null);
      setFollowing(false);
      setJourney((n) => n + 1);
      if (mode !== "office") onMode("office");
    },
    [mode, onMode, player],
  );
  const home = useCallback(() => {
    player.place(SPAWN);
    setFollowing(false);
    setJourney((n) => n + 1);
  }, [player]);

  const start = (request: RunRequest) => {
    setPanel(null);
    void sim.start(request);
  };
  const watch = (name: string) => {
    setPanel(null);
    void sim.watch(name);
  };

  useEffect(() => {
    if (!entered || panel) return;
    const press = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      if (event.code === "KeyM") open("directory");
      else if (event.code === "KeyO") onMode(overview ? "office" : "overview");
      else if (event.code === "KeyC") onMode("classic");
      else if (event.code === "KeyR" && !overview) home();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [entered, home, onMode, open, overview, panel]);

  const follow = useFollow(following && running && !overview, data.active);
  useSound(settings, data.events);

  const lastEvent = sim.events.findLast((e) => describe(e) !== null);
  const news = lastEvent ? describe(lastEvent) : null;
  const hint = running
    ? "Starting the recovery."
    : overview
      ? "Drag to turn, scroll to zoom, choose a department to visit it."
      : locked
        ? "Press Esc to free the mouse."
        : touch
          ? "Drag to look, use the pad to walk."
          : "Click the scene to look around. Follow the arrows to the red button, or cause a crisis from here.";
  const finish = sim.events.findLast((e) => e.type === "run_finished");
  const result = finish?.type === "run_finished" && finish.seq !== seenResult ? finish : null;
  const teamRuns = benchmark?.results.filter((r) => r.strategy === "team") ?? [];
  const showcase = teamRuns.find((r) => r.outcome === "recovered") ?? teamRuns[0];
  const health = shownHealth(sim.business, sim.incident !== null && data.outcome === null).level;
  const facts: [string, string, string?][] = [
    ["Health", { healthy: "Healthy", recovering: "Recovering", at_risk: "At risk", disrupted: "Disrupted" }[health], { healthy: "text-[#5fd39a]", recovering: "text-[#f5c04f]", at_risk: "text-[#f5c04f]", disrupted: "text-[#ff8b7d]" }[health]],
    ["Cash", displayMoney(sim.business.cashCents)],
    ["Delivered", `${sim.business.orders.filter((o) => o.status === "fulfilled").length} of ${sim.business.orders.length}`],
    ["Shop clock", `Hour ${sim.business.clockHour}`],
  ];
  const glass = "border border-white/15 bg-[#0d1826]/80 backdrop-blur-sm";
  const iconButton = "rounded-md border border-white/20 p-1.5 hover:bg-white/15 sm:p-2";

  return (
    <div ref={stage} className="absolute inset-0" data-ready={ready} data-quality={quality}>
      <div aria-hidden="true" className={`absolute inset-0 touch-none ${overview ? "" : locked ? "" : "cursor-grab active:cursor-grabbing"}`}>
        <Canvas
          shadows={quality === "low" ? false : "soft"}
          dpr={[1, DPR[quality]]}
          camera={{ fov: 62, near: 0.08, far: 170, position: [SPAWN.x, 1.65, SPAWN.z] }}
          gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping }}
          onCreated={({ gl }) => {
            gl.domElement.addEventListener("webglcontextlost", (event) => {
              event.preventDefault();
              // Leaving the 3D view also ends its context. Only a loss on screen is a failure.
              if (gl.domElement.isConnected) onBroken();
            });
            setReady(true);
          }}
        >
          <OfficeScene data={data} quality={quality} overview={overview} target={target} player={player} still={settings.reducedMotion} onVisit={go} />
          <CameraRig
            overview={overview}
            follow={follow}
            onFollowEnd={() => {
              if (follow) player.place(VIEWPOINTS[follow]);
              setFollowing(false);
            }}
            player={player}
            pad={pad}
            active={entered && panel === null}
            settings={settings}
            journey={journey}
            onTarget={setTarget}
            onUse={open}
            onLock={setLocked}
            overviewControl={overviewControl}
          />
          {overview && <LabelPlacer labels={labels} />}
          <PerformanceGuide auto={settings.quality === "auto"} quality={quality} onChange={setMeasured} readout={fps} />
          {quality === "high" && (
            <Suspense fallback={null}>
              <Effects />
            </Suspense>
          )}
        </Canvas>
      </div>

      {entered && overview && <OverviewLabels labels={labels} agents={data.agents} onVisit={go} />}

      {entered && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3 text-sm sm:p-4 [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
          <header className="flex flex-wrap items-start justify-between gap-3">
            <div className={`flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg px-4 py-2 ${glass}`}>
              <h1 className="font-semibold">ChaosOffice</h1>
              <dl className="hidden gap-x-6 md:flex">
                {facts.map(([label, value, tone]) => (
                  <div key={label} className="flex items-baseline gap-2">
                    <dt className="text-white/65">{label}</dt>
                    <dd className={`font-semibold tabular-nums ${tone ?? ""}`}>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className={`flex max-w-full items-center gap-1.5 rounded-lg p-1.5 sm:gap-2 ${glass}`}>
              {settings.showFps && <span ref={fps} className="px-2 tabular-nums text-white/80" />}
              <ViewSwitch mode={mode} onChange={onMode} dark />
              <button type="button" aria-label="Map and directory" title="Map (M)" onClick={() => open("directory")} className={iconButton}><MapPinned aria-hidden="true" className="size-4" /></button>
              <button type="button" aria-label="Activity" title="Activity" aria-pressed={showFeed} onClick={() => setShowFeed(!showFeed)} className={iconButton}><List aria-hidden="true" className="size-4" /></button>
              <button type="button" aria-label="Settings" title="Settings" onClick={() => open("settings")} className={iconButton}><Gear aria-hidden="true" className="size-4" /></button>
            </div>
          </header>

          <div className="absolute inset-x-3 top-32 flex justify-center md:top-20">
            <RunBadge sim={sim} className="max-w-full shadow-lg" />
          </div>

          {showFeed && (
            <aside className="pointer-events-auto absolute bottom-24 right-3 top-20 w-88 max-w-[calc(100vw-1.5rem)] rounded-lg bg-paper p-4 text-ink shadow-xl sm:right-4">
              <Feed events={sim.events} running={running} onSkip={sim.skip} height="h-[calc(100dvh-15rem)]" />
            </aside>
          )}

          {intro && !target && !overview && sim.phase === "idle" && !showFeed && (
            <section aria-label="Getting started" className={`pointer-events-auto absolute right-4 top-20 hidden w-72 rounded-lg p-4 md:block ${glass}`}>
              <button type="button" aria-label="Hide getting started" onClick={() => setIntro(false)} className="absolute right-2 top-2 rounded p-1 hover:bg-white/15"><X aria-hidden="true" className="size-4" /></button>
              <h2 className="pr-6 text-base font-semibold">You are the office manager</h2>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-white/85">
                <li>Press <strong className="text-white">Cause a crisis</strong> and pick what goes wrong.</li>
                <li>Watch the agents repair the shop.</li>
                <li>Walk up to any desk and press E to see what that agent did.</li>
              </ol>
            </section>
          )}

          {!overview && (
            <div aria-hidden="true" className={`absolute left-1/2 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/40 ${target ? "scale-150 bg-chaos" : "bg-white/90"}`} />
          )}

          <footer className="flex items-end justify-between gap-3">
            <div className={`hidden w-52 shrink-0 rounded-lg p-1.5 md:block [&_[role=button]]:pointer-events-auto ${overview ? "invisible" : glass}`}>
              <Minimap agents={data.agents} player={player} onGo={overview ? undefined : go} className="block w-full" />
            </div>
            <div className="mx-auto flex min-w-0 max-w-3xl flex-1 flex-col items-center gap-2">
              {result && (
                <div role="status" className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-lg bg-paper px-4 py-3 text-ink shadow-xl">
                  <span>
                    <strong className={OUTCOMES[result.outcome].tone}>{OUTCOMES[result.outcome].title}.</strong> {result.metrics.ordersRecovered} of {result.metrics.ordersTotal} orders delivered.
                  </span>
                  <button type="button" onClick={() => open("result")} className="rounded-md bg-ink px-3 py-1.5 font-medium text-white">See the result</button>
                  <button type="button" onClick={() => setSeenResult(result.seq)} className="underline underline-offset-2">Dismiss</button>
                </div>
              )}
              {sim.error && (
                <p role="alert" className="rounded-lg border-l-4 border-bad bg-paper px-4 py-2 text-ink">
                  {sim.error}{" "}
                  {sim.phase === "idle" && showcase && (
                    <button type="button" onClick={() => watch(recordingName(showcase))} className="font-medium underline underline-offset-2">Watch a recorded AI run</button>
                  )}
                </p>
              )}
              {target && !overview && panel === null && (
                <button type="button" onClick={() => open(target)} className={`rounded-full px-4 py-2 font-medium ${glass}`}>
                  <kbd className="mr-2 rounded border border-white/40 px-1.5 py-0.5 font-sans text-xs">E</kbd>
                  {TARGET_NAMES[target].prompt}
                </button>
              )}
              {sim.incident && !result && (
                <p className={`max-w-full rounded-full px-4 py-1 text-white/85 ${glass}`}>
                  <span className="font-semibold text-[#ff8b7d]">{sim.incident.title}</span>
                  {running ? `. ${data.active ? `${ACTOR_NAMES[data.active]} is working` : "Recovery in progress"}.` : data.outcome ? `. ${OUTCOMES[data.outcome].title}.` : "."}
                </p>
              )}
              <div className={`flex w-full min-w-0 items-center gap-3 rounded-lg px-4 py-2.5 ${glass}`}>
                {news ? (
                  <button
                    type="button"
                    aria-expanded={showAll}
                    title={showAll ? "Show less" : "Show the whole message"}
                    onClick={() => setShowAll(!showAll)}
                    className={`min-w-0 flex-1 text-left leading-snug [overflow-wrap:anywhere] ${showAll ? "max-h-[40vh] overflow-y-auto" : "line-clamp-3"}`}
                  >
                    <span aria-live="polite">
                      <strong className={`block font-semibold ${ON_DARK[news.tone] ?? ""}`}>{news.title}</strong>
                      <span className="text-white/85">{news.body}</span>
                    </span>
                  </button>
                ) : (
                  <p className="min-w-0 flex-1 leading-snug">{hint}</p>
                )}
                {running && !overview && (
                  <button type="button" aria-pressed={following} onClick={() => setFollowing(!following)} className="shrink-0 font-medium underline underline-offset-4">
                    {following ? "Stop following" : "Follow the work"}
                  </button>
                )}
                {running ? (
                  <button type="button" onClick={sim.skip} className="shrink-0 font-medium underline underline-offset-4">Skip ahead</button>
                ) : (
                  <button type="button" onClick={() => open("manager")} className="shrink-0 rounded-md bg-chaos px-3 py-1.5 font-semibold hover:bg-chaos-dark">Cause a crisis</button>
                )}
              </div>
            </div>
            <div className="hidden w-52 shrink-0 justify-end md:flex">
              {overview && (
                <div role="group" aria-label="Overview camera" className={`flex gap-1 rounded-lg p-1.5 ${glass}`}>
                  {OVERVIEW_BUTTONS.map(({ name, Icon, change }) => (
                    <button key={name} type="button" aria-label={name} title={name} className="rounded-md p-1.5 hover:bg-white/15" onClick={() => change(overviewControl.current)}>
                      <Icon aria-hidden="true" className="size-4" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </footer>
          {!overview && <TouchPad pad={pad} />}
        </div>
      )}

      {panel && (
        <PanelBody
          key={panel}
          id={panel}
          note={(isAgent(panel) || panel === "result" || panel === "business") ? <RunBadge sim={sim} controls={false} className="mb-5" /> : null}
          onClose={close}
        >
          {isAgent(panel) && <AgentPanel agent={data.agents[panel]} events={sim.events} shop={sim.business} />}
          {panel === "manager" && (
            <div className="flex flex-col gap-6">
              {sim.incident && (
                <div className="border-l-4 border-chaos bg-white px-4 py-3 text-sm">
                  <p className="font-semibold">{sim.incident.title}</p>
                  <ul className="mt-1 list-disc pl-5 text-muted">{sim.incident.effects.map((effect) => <li key={effect}>{effect}</li>)}</ul>
                </div>
              )}
              <ChaosPanel model={model} busy={running} onStart={start} />
              <p className="text-sm text-muted">{model ? `Connected AI model: ${model}.` : "No AI model is connected, so only the fixed rules can run live."}</p>
              <div className="flex flex-wrap gap-3 border-t border-line pt-4 text-sm">
                {showcase && (
                  <button type="button" disabled={running} onClick={() => watch(recordingName(showcase))} className="rounded-md border border-ink px-3 py-1.5 font-medium enabled:hover:bg-white disabled:opacity-40">
                    Watch a recorded AI team run
                  </button>
                )}
                <button
                  type="button"
                  disabled={sim.phase === "idle" || sim.phase === "starting"}
                  onClick={() => {
                    sim.reset();
                    setPanel(null);
                  }}
                  className="flex items-center gap-2 rounded-md border border-ink px-3 py-1.5 font-medium enabled:hover:bg-white disabled:opacity-40"
                >
                  <RotateCcw aria-hidden="true" className="size-4" /> Reset shop
                </button>
              </div>
            </div>
          )}
          {panel === "business" && <Records business={sim.business} />}
          {panel === "benchmark" && <Benchmarks report={benchmark} onWatch={watch} disabled={running} />}
          {panel === "result" && <Results events={sim.events} />}
          {panel === "settings" && <SettingsPanel settings={settings} quality={quality} onChange={update} />}
          {panel === "directory" && (
            <div className="flex flex-col gap-6">
              <p className="text-muted">Choose a place to go there.</p>
              <Minimap agents={data.agents} player={player} onGo={go} className="mx-auto block w-full max-w-sm rounded-lg" />
              <div>
                <h3 className="mb-1 font-semibold">Controls</h3>
                <Controls />
              </div>
            </div>
          )}
        </PanelBody>
      )}
    </div>
  );
}

/** The feed's colours, readable on the dark bar. */
const ON_DARK: Record<string, string> = { "text-good": "text-[#5fd39a]", "text-warn": "text-[#f5c04f]", "text-bad": "text-[#ff8b7d]" };

type OverviewAsk = { turn: number; zoom: number; reset: boolean };
const OVERVIEW_BUTTONS = [
  { name: "Turn left", Icon: RotateCcw, change: (c: OverviewAsk) => void (c.turn -= Math.PI / 8) },
  { name: "Turn right", Icon: RotateCw, change: (c: OverviewAsk) => void (c.turn += Math.PI / 8) },
  { name: "Zoom in", Icon: ZoomIn, change: (c: OverviewAsk) => void (c.zoom *= 0.8) },
  { name: "Zoom out", Icon: ZoomOut, change: (c: OverviewAsk) => void (c.zoom *= 1.25) },
  { name: "Show the whole office", Icon: Scan, change: (c: OverviewAsk) => void (c.reset = true) },
];

const TITLES: Partial<Record<PanelId, string>> = {
  manager: "Manager station",
  business: "Shop records",
  benchmark: "Benchmark",
  directory: "Map and directory",
  settings: "Settings",
  result: "Result",
};

function PanelBody({ id, note, onClose, children }: { id: PanelId; note: React.ReactNode; onClose: () => void; children: React.ReactNode }) {
  return (
    <Panel title={TITLES[id] ?? TARGET_NAMES[id as TargetId].name} wide={id === "business" || id === "benchmark" || id === "result"} onClose={onClose}>
      {note}
      {children}
    </Panel>
  );
}

/** Which desk to watch. Changes no faster than a person can take in. */
function useFollow(on: boolean, active: AgentRole | null) {
  const [desk, setDesk] = useState<AgentRole | null>(null);
  const since = useRef(0);
  useEffect(() => {
    if (!on || !active || active === desk) return;
    const wait = Math.max(0, since.current + FOLLOW_MS - performance.now());
    const timer = setTimeout(() => {
      since.current = performance.now();
      setDesk(active);
    }, wait);
    return () => clearTimeout(timer);
  }, [on, active, desk]);
  return on ? desk : null;
}

function useSound({ sound, volume }: Settings, events: OfficeData["events"]) {
  const player = useRef<OfficeSound | null>(null);
  const heard = useRef(events.length);
  useEffect(() => {
    const latest = events.at(-1);
    const isNew = events.length > heard.current;
    heard.current = events.length;
    if (!sound || !isNew || !latest) return;
    player.current ??= new OfficeSound();
    player.current.play(latest, volume);
  }, [events, sound, volume]);
  useEffect(() => () => player.current?.close(), []);
}
