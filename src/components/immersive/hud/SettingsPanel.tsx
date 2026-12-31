import type { Quality, Settings } from "@/lib/immersive/settings";

const LEVELS: { id: Settings["quality"]; name: string; hint: string }[] = [
  { id: "auto", name: "Automatic", hint: "Follows the measured frame rate" },
  { id: "low", name: "Low", hint: "No shadows, for older computers" },
  { id: "medium", name: "Medium", hint: "Shadows and desk lighting" },
  { id: "high", name: "High", hint: "Contact shadows, glow and sharper detail" },
];

export const CONTROLS: [keys: string, what: string][] = [
  ["W A S D or arrow keys", "Move and turn"],
  ["Mouse", "Look. Click the scene to capture the pointer, or drag"],
  ["Shift", "Move faster"],
  ["E or click", "Use what you are looking at"],
  ["M", "Map, and travel to any desk"],
  ["O", "Overview from above"],
  ["R", "Back to the entrance"],
  ["C", "Dashboard"],
  ["Esc", "Release the mouse or close a panel"],
];

export function Controls() {
  return (
    <dl className="text-sm">
      {CONTROLS.map(([keys, what]) => (
        <div key={keys} className="flex gap-4 border-t border-line py-2">
          <dt className="w-44 shrink-0 font-medium">{keys}</dt>
          <dd className="text-muted">{what}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SettingsPanel({ settings, quality, onChange }: { settings: Settings; quality: Quality; onChange: (change: Partial<Settings>) => void }) {
  const toggle = (key: "reducedMotion" | "headBob" | "sound" | "showFps", name: string, hint: string) => (
    <label className="flex items-start gap-3 border-t border-line py-2.5">
      <input type="checkbox" checked={settings[key]} onChange={(e) => onChange({ [key]: e.target.checked })} className="mt-1 size-4 accent-chaos" />
      <span>
        <span className="block font-medium">{name}</span>
        <span className="block text-sm text-muted">{hint}</span>
      </span>
    </label>
  );
  return (
    <div className="flex flex-col gap-8">
      <fieldset>
        <legend className="mb-1 font-semibold">Picture quality</legend>
        {LEVELS.map(({ id, name, hint }) => (
          <label key={id} className="flex items-baseline gap-3 py-1">
            <input type="radio" name="quality" checked={settings.quality === id} onChange={() => onChange({ quality: id })} className="translate-y-0.5 accent-chaos" />
            <span>
              <span className="font-medium">{name}</span> <span className="text-sm text-muted">{id === "auto" ? `${hint}. Now ${quality}` : hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <label className="block">
        <span className="font-semibold">Look speed</span>
        <input type="range" min={0.3} max={2.5} step={0.1} value={settings.sensitivity} onChange={(e) => onChange({ sensitivity: Number(e.target.value) })} className="mt-2 block w-full accent-chaos" />
      </label>
      <div>
        {toggle("reducedMotion", "Reduce motion", "No camera glides and calmer characters")}
        {toggle("headBob", "Walking sway", "A slight movement with each step")}
        {toggle("sound", "Sound", "Quiet cues when an agent acts, hands over or fails")}
        {settings.sound && (
          <label className="block border-t border-line py-2.5">
            <span className="font-medium">Volume</span>
            <input type="range" min={0.1} max={1} step={0.1} value={settings.volume} onChange={(e) => onChange({ volume: Number(e.target.value) })} className="mt-1 block w-full accent-chaos" />
          </label>
        )}
        {toggle("showFps", "Show frame rate", "Measured in this browser, right now")}
      </div>
      <div>
        <h3 className="mb-1 font-semibold">Controls</h3>
        <Controls />
      </div>
    </div>
  );
}
