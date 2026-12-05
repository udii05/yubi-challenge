import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { Policy, PolicyPack, PolicyRule } from "../types";
import { parsePolicyPack } from "./schema";

import collectionsJson from "../../../policies/collections-in.json";
import outboundSalesJson from "../../../policies/outbound-sales.json";

const BUILT_IN: Record<string, unknown> = {
  "collections-in": collectionsJson,
  "outbound-sales": outboundSalesJson,
};

const cache = new Map<string, PolicyPack>();

export function policyDir(): string {
  return process.env.PRAMAAN_POLICY_DIR ?? path.join(process.cwd(), "policies");
}

function parseBuiltIn(id: string): PolicyPack | null {
  const raw = BUILT_IN[id];
  return raw ? parsePolicyPack(raw) : null;
}

/**
 * Load a policy pack by id (`collections-in`) or by JSON path. Built-ins are
 * bundled so the container works without a writable policy directory; extra
 * packs are read from `policies/`.
 */
export function loadPolicyPack(idOrPath = "collections-in"): PolicyPack {
  const cacheKey = idOrPath;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const builtIn = parseBuiltIn(idOrPath);
  if (builtIn) {
    cache.set(cacheKey, builtIn);
    return builtIn;
  }

  const filePath = idOrPath.endsWith(".json")
    ? path.resolve(idOrPath)
    : path.join(policyDir(), `${idOrPath}.json`);
  const raw = JSON.parse(readFileSync(filePath, "utf8")) as unknown;
  const pack = parsePolicyPack(raw);
  cache.set(cacheKey, pack);
  cache.set(pack.id, pack);
  return pack;
}

export function listPolicyPacks(): PolicyPack[] {
  const found = new Map<string, PolicyPack>();
  for (const id of Object.keys(BUILT_IN)) {
    const pack = parseBuiltIn(id);
    if (pack) found.set(pack.id, pack);
  }
  try {
    for (const file of readdirSync(policyDir())) {
      if (!file.endsWith(".json")) continue;
      try {
        const pack = parsePolicyPack(JSON.parse(readFileSync(path.join(policyDir(), file), "utf8")));
        found.set(pack.id, pack);
      } catch {
        // A malformed pack must not take down the console; the CLI reports it.
      }
    }
  } catch {
    // No external policy directory in this runtime; built-ins are enough.
  }
  return [...found.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export const RULE_CODES = {
  CALL_WINDOW: "CALL_WINDOW",
  CONTACT_ELIGIBILITY: "CONTACT_ELIGIBILITY",
  AI_DISCLOSURE_IN_SCRIPT: "AI_DISCLOSURE_IN_SCRIPT",
  AI_DISCLOSURE_SPOKEN: "AI_DISCLOSURE_SPOKEN",
  NO_THIRD_PARTY_DISCLOSURE: "NO_THIRD_PARTY_DISCLOSURE",
  NO_PROHIBITED_CONDUCT: "NO_PROHIBITED_CONDUCT",
  NO_SENSITIVE_DATA_REQUEST: "NO_SENSITIVE_DATA_REQUEST",
} as const;

export const DEFAULT_PACK = loadPolicyPack("collections-in");

export const DEFAULT_POLICY: Policy = {
  id: DEFAULT_PACK.id,
  name: DEFAULT_PACK.name,
  version: DEFAULT_PACK.version,
  owner: DEFAULT_PACK.owner,
  createdAt: DEFAULT_PACK.createdAt,
  jurisdiction: DEFAULT_PACK.jurisdiction,
  disclaimer: DEFAULT_PACK.disclaimer,
};

export const DEFAULT_RULES: PolicyRule[] = DEFAULT_PACK.rules;

export function ruleByCode(code: string, pack: PolicyPack = DEFAULT_PACK): PolicyRule | undefined {
  return pack.rules.find((rule) => rule.code === code);
}

export function getPolicy(): Policy {
  return DEFAULT_POLICY;
}
