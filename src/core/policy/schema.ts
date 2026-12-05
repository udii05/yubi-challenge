import { z } from "zod";
import type { PolicyPack } from "../types";

const severity = z.enum(["info", "low", "medium", "high", "critical"]);
const phase = z.enum(["pre_call", "in_call", "post_call"]);
const kind = z.enum(["deterministic", "semantic"]);

export const policyRuleSchema = z.object({
  id: z.string().min(1),
  code: z.string().min(1),
  implementation: z.string().min(1),
  title: z.string().min(1),
  phase,
  kind,
  severity,
  clauseRef: z.string().min(1),
  citation: z.string().min(1),
  citationNote: z.string().default("Category reference only. Verify against the primary source."),
  description: z.string().min(1),
  config: z.record(z.unknown()).default({}),
});

export const policyPackSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  version: z.string().min(1),
  owner: z.string().min(1),
  createdAt: z.string().min(1),
  jurisdiction: z.string().optional(),
  disclaimer: z.string().min(1),
  rules: z.array(policyRuleSchema).min(1),
});

export function parsePolicyPack(input: unknown): PolicyPack {
  const parsed = policyPackSchema.parse(input);
  const codes = new Set<string>();
  for (const rule of parsed.rules) {
    if (codes.has(rule.code)) {
      throw new Error(`Policy pack ${parsed.id} has duplicate rule code ${rule.code}`);
    }
    codes.add(rule.code);
  }
  return parsed as PolicyPack;
}
