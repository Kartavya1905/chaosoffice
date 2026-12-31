"use client";

import { CopyMinus, Droplets, PackageX, PiggyBank, ServerCrash, TrendingUp, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { DISRUPTION_CATALOG } from "@/lib/simulation/disruptions";
import { MAX_CUSTOM_LENGTH, type RunRequest } from "@/lib/validation/run-request";
import { DISRUPTIONS, type DisruptionKind, type Strategy } from "@/types/domain";
import { STRATEGY_NAMES } from "../labels";

const ICONS: Record<DisruptionKind, LucideIcon> = {
  supplier_cancellation: PackageX,
  demand_surge: TrendingUp,
  inventory_shortage: Droplets,
  budget_cut: PiggyBank,
  api_timeout: ServerCrash,
  duplicate_transaction: CopyMinus,
};
/** Suggested to newcomers: every approach has recovered it fully, so it shows the whole story. */
const FIRST_TRY: DisruptionKind = "demand_surge";
const STRATEGIES: { id: Strategy; hint: string }[] = [
  { id: "team", hint: "Five agents share the work" },
  { id: "solo", hint: "One agent does every job" },
  { id: "rules", hint: "A script, no AI" },
];

export function ChaosPanel({
  model,
  busy,
  onStart,
}: {
  model: string | null;
  busy: boolean;
  onStart: (request: RunRequest) => void;
}) {
  const [chosen, setChosen] = useState<DisruptionKind[]>([FIRST_TRY]);
  const [custom, setCustom] = useState("");
  const [strategy, setStrategy] = useState<Strategy>(model ? "team" : "rules");
  const text = custom.trim();
  const ready = chosen.length > 0 || text.length > 0;

  const toggle = (kind: DisruptionKind) =>
    setChosen((now) => (now.includes(kind) ? now.filter((k) => k !== kind) : [...now, kind]));

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !busy) onStart({ strategy, disruptions: chosen, ...(text ? { custom: text } : {}) });
      }}
    >
      <fieldset disabled={busy}>
        <legend className="text-lg font-semibold">What goes wrong?</legend>
        <p className="mb-2 text-sm text-muted">Pick one, or stack several.</p>
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
          {DISRUPTIONS.map((kind) => {
            const Icon = ICONS[kind];
            const on = chosen.includes(kind);
            return (
              <button
                key={kind}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(kind)}
                className={`flex items-start gap-3 rounded-md border px-3 py-2 text-left transition-colors disabled:opacity-60 ${
                  on ? "border-chaos bg-lit" : "border-line bg-white enabled:hover:border-ink"
                }`}
              >
                <Icon aria-hidden="true" className={`mt-0.5 size-5 shrink-0 ${on ? "text-chaos" : "text-muted"}`} />
                <span>
                  <span className="block font-medium">{DISRUPTION_CATALOG[kind].label}
                    {kind === FIRST_TRY && <span className="font-normal text-muted"> (good first try)</span>}
                  </span>
                  {on && <span className="block text-sm leading-snug text-muted">{DISRUPTION_CATALOG[kind].blurb}</span>}
                </span>
              </button>
            );
          })}
        </div>
        {model && (
          <label className="mt-3 block">
            <span className="text-sm font-medium">Or describe your own</span>
            <textarea
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              maxLength={MAX_CUSTOM_LENGTH}
              rows={2}
              placeholder="The warehouse flooded and our main supplier quit"
              className="mt-1 block w-full rounded-md border border-line bg-white p-2.5 text-sm placeholder:text-muted disabled:opacity-60"
            />
          </label>
        )}
      </fieldset>

      <fieldset disabled={busy}>
        <legend className="mb-2 text-lg font-semibold">Who repairs it?</legend>
        <div className="flex flex-col gap-1">
          {STRATEGIES.map(({ id, hint }) => {
            const unavailable = id !== "rules" && !model;
            return (
              <label key={id} className={`flex items-baseline gap-2.5 py-1 ${unavailable ? "text-muted" : ""}`}>
                <input
                  type="radio"
                  name="strategy"
                  checked={strategy === id}
                  disabled={unavailable}
                  onChange={() => setStrategy(id)}
                  className="translate-y-0.5 accent-chaos"
                />
                <span>
                  <span className="font-medium">{STRATEGY_NAMES[id]}</span>{" "}
                  <span className="text-sm text-muted">{unavailable ? "Needs an AI model" : hint}</span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <button
        type="submit"
        disabled={!ready || busy}
        className="rounded-md bg-chaos px-4 py-3 font-semibold text-white transition-colors enabled:hover:bg-chaos-dark disabled:cursor-not-allowed disabled:bg-muted"
      >
        {busy ? "Recovery in progress" : ready ? "Break the business" : "Choose a disruption"}
      </button>
    </form>
  );
}
