import { z } from "zod";
import { DISRUPTIONS } from "@/types/domain";

export const MAX_CUSTOM_LENGTH = 240;

export const runRequestSchema = z
  .strictObject({
    strategy: z.enum(["team", "solo", "rules"]),
    disruptions: z.array(z.enum(DISRUPTIONS)).max(DISRUPTIONS.length).default([]),
    custom: z.string().trim().max(MAX_CUSTOM_LENGTH).optional(),
  })
  .refine((r) => r.disruptions.length > 0 || r.custom, {
    message: "Choose or describe at least one disruption",
  });

export type RunRequest = z.input<typeof runRequestSchema>;
