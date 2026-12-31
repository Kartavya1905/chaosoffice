import { z } from "zod";
import { AGENT_ROLES, type Actor } from "@/types/domain";
import { toolsFor } from "@/lib/tools/registry";

export const MAX_TOOL_CALLS_PER_TURN = 8;

/**
 * What a model must return each turn. Tool arguments stay `unknown` here: the
 * tool layer validates them, so one bad call cannot discard the whole turn.
 */
export const decisionSchema = z.object({
  summary: z.string().trim().min(1).transform((s) => s.slice(0, 300)),
  evidence: z
    .array(z.string())
    .default([])
    .transform((items) => items.slice(0, 4).map((item) => item.slice(0, 200))),
  toolCalls: z
    .array(z.object({ tool: z.string().max(60), args: z.unknown() }))
    .default([])
    .transform((calls) => calls.slice(0, MAX_TOOL_CALLS_PER_TURN)),
  handoff: z
    .object({
      to: z.enum([...AGENT_ROLES, "none"]),
      message: z.string().transform((s) => s.slice(0, 300)),
    })
    .default({ to: "none", message: "" }),
});

export type Decision = z.infer<typeof decisionSchema>;

type Json = Record<string, unknown>;

/** Keeps the subset of JSON Schema that Gemini and Ollama both accept. */
function simplify(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(simplify);
  if (!value || typeof value !== "object") return value;
  const dropped = ["$schema", "pattern", "minLength", "maxLength", "minimum", "maximum", "format"];
  return Object.fromEntries(
    Object.entries(value as Json)
      .filter(([key]) => !dropped.includes(key))
      .map(([key, inner]) => [key, simplify(inner)]),
  );
}

/** JSON Schema for one actor: it can only name tools that actor may use. */
export function decisionJsonSchema(actor: Actor): Json {
  const text = { type: "string" };
  return {
    type: "object",
    properties: {
      summary: text,
      evidence: { type: "array", items: text },
      toolCalls: {
        type: "array",
        items: {
          anyOf: toolsFor(actor).map((tool) => ({
            type: "object",
            properties: {
              tool: { type: "string", enum: [tool.name] },
              args: simplify(z.toJSONSchema(tool.input)),
            },
            required: ["tool", "args"],
          })),
        },
      },
      handoff: {
        type: "object",
        properties: {
          to: { type: "string", enum: [...AGENT_ROLES.filter((r) => r !== actor), "none"] },
          message: text,
        },
        required: ["to", "message"],
      },
    },
    required: ["summary", "evidence", "toolCalls", "handoff"],
  };
}
