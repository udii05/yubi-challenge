import type { PolicyPack, PolicyRule } from "../types";
import { hashJson } from "../evidence/hash";
import {
  buildNegationIndex,
  compilePatterns,
  compileTerms,
  type NegationIndex,
  type PatternMatcher,
  type TermMatcher,
} from "../text";

export interface CompiledRule extends PolicyRule {
  termMatchers: Map<string, TermMatcher>;
  patternMatchers: Map<string, PatternMatcher>;
  amountRegex: RegExp | null;
  negation: NegationIndex;
}

export interface CompiledPolicy {
  pack: PolicyPack;
  rules: CompiledRule[];
  byCode: Map<string, CompiledRule>;
  preCall: CompiledRule[];
  inCall: CompiledRule[];
  postCall: CompiledRule[];
  configHash: string;
}

const TERM_CONFIG_KEYS = new Set([
  "verificationTerms",
  "sensitiveTerms",
  "thirdPartyTerms",
  "threatTerms",
  "falseLegalTerms",
  "abuseTerms",
  "optOutTerms",
  "pressureTerms",
  "piiTerms",
  "requestTerms",
  "safeTerms",
]);

function compileRule(rule: PolicyRule): CompiledRule {
  const termMatchers = new Map<string, TermMatcher>();
  const patternMatchers = new Map<string, PatternMatcher>();
  let amountRegex: RegExp | null = null;

  for (const [key, raw] of Object.entries(rule.config)) {
    if (key === "amountPattern" && typeof raw === "string") {
      try {
        amountRegex = new RegExp(raw, "iu");
      } catch {
        amountRegex = null;
      }
      continue;
    }
    if (!Array.isArray(raw) || raw.some((entry) => typeof entry !== "string")) continue;
    const values = raw as string[];
    if (key === "requiredAny") {
      patternMatchers.set(key, compilePatterns(values));
    } else if (TERM_CONFIG_KEYS.has(key) || key.endsWith("Terms")) {
      if (key === "negationTerms") continue;
      termMatchers.set(key, compileTerms(values));
    }
  }

  const negationTerms = Array.isArray(rule.config.negationTerms)
    ? (rule.config.negationTerms as string[])
    : [];

  return {
    ...rule,
    termMatchers,
    patternMatchers,
    amountRegex,
    negation: buildNegationIndex(negationTerms),
  };
}

/**
 * Compile a policy pack once. The resulting object is immutable and safe to
 * share across audits; all regexes are precompiled.
 */
export function compilePolicy(pack: PolicyPack): CompiledPolicy {
  const rules = pack.rules.map(compileRule);
  return {
    pack,
    rules,
    byCode: new Map(rules.map((rule) => [rule.code, rule])),
    preCall: rules.filter((rule) => rule.phase === "pre_call"),
    inCall: rules.filter((rule) => rule.phase === "in_call"),
    postCall: rules.filter((rule) => rule.phase === "post_call"),
    configHash: hashJson({
      policyId: pack.id,
      policyVersion: pack.version,
      rules: pack.rules.map((rule) => ({
        code: rule.code,
        implementation: rule.implementation,
        phase: rule.phase,
        kind: rule.kind,
        severity: rule.severity,
        config: rule.config,
      })),
    }),
  };
}
