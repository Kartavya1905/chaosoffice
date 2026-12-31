import type { ViewMode } from "@/lib/immersive/settings";

const NAMES: Record<ViewMode, string> = { office: "Walk", overview: "Overview", classic: "Dashboard" };

/** One run, three ways to look at it. Switching never restarts anything. */
export function ViewSwitch({ mode, onChange, dark = false }: { mode: ViewMode; onChange: (mode: ViewMode) => void; dark?: boolean }) {
  return (
    <div role="group" aria-label="View" className={`flex rounded-md border p-0.5 text-sm ${dark ? "border-white/20 bg-black/20" : "border-line bg-white"}`}>
      {(Object.keys(NAMES) as ViewMode[]).map((id) => {
        const on = id === mode;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(id)}
            className={`rounded px-2 py-1 sm:px-3 font-medium ${on ? (dark ? "bg-white text-ink" : "bg-ink text-white") : dark ? "text-white/80 hover:text-white" : "text-muted hover:text-ink"}`}
          >
            {NAMES[id]}
          </button>
        );
      })}
    </div>
  );
}
