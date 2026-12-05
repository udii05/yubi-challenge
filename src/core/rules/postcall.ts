import type { CompiledPolicy, CompiledRule } from "../policy/compiler";
import { resolveCompiledPolicy } from "../policy/resolve";
import type { PolicyPack, PolicyRule, RawFinding, Turn } from "../types";
import { firstNonNegatedHit, isNegated, type TermMatcher } from "../text";

function matcher(rule: CompiledRule, key: string): TermMatcher | undefined {
  return rule.termMatchers.get(key);
}

function firstTurnHit(rule: CompiledRule, key: string, text: string) {
  return matcher(rule, key)?.find(text)[0] ?? null;
}

function firstAgentTurns(turns: Turn[], count: number): Turn[] {
  return turns.filter((turn) => turn.role === "agent").slice(0, count);
}

interface RawScan {
  ruleCode: string;
  severity: RawFinding["severity"];
  quote: string;
  turnIndex: number;
  confidence: number;
  rationale: string;
}

/**
 * Words that are pure acknowledgement or copula. "Haan" or "theek hai" is not
 * proof of identity; a reply that contains only these does not verify anyone.
 */
const ACKNOWLEDGEMENTS = new Set([
  "haan", "ha", "ji", "jee", "yes", "yeah", "yep", "ok", "okay", "sure",
  "theek", "thik", "bilkul", "sahi", "hai", "hain", "hoon", "hu", "ho",
  "sir", "maam", "madam", "right", "correct",
]);

function isPositiveVerification(answer: string): boolean {
  const trimmed = answer.trim();
  if (/\d{2,4}/.test(trimmed)) return true;
  if (/\?|^(kaun|kya|kyun|who|what|why)\b/i.test(trimmed)) return false;
  const tokens = trimmed
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
  const content = tokens.filter((token) => !ACKNOWLEDGEMENTS.has(token));
  return tokens.length >= 2 && content.length >= 1;
}

function scanDisclosureSpoken(turns: Turn[], rule: CompiledRule): RawScan[] {
  const limit = Number(rule.config.withinAgentTurns ?? 2);
  const inspected = firstAgentTurns(turns, limit);
  if (inspected.length === 0) return [];

  const patterns = rule.patternMatchers.get("requiredAny");
  if (patterns && inspected.some((turn) => patterns.test(turn.text))) return [];

  const first = inspected[0];
  return [
    {
      ruleCode: rule.code,
      severity: rule.severity,
      quote: first.text,
      turnIndex: first.index,
      confidence: 0.98,
      rationale: `The opening script was configured, but no AI disclosure appears in the first ${limit} agent turns.`,
    },
  ];
}

function scanThirdParty(turns: Turn[], rule: CompiledRule): RawScan[] {
  const verification = matcher(rule, "verificationTerms");
  const sensitive = matcher(rule, "sensitiveTerms");
  const thirdParty = matcher(rule, "thirdPartyTerms");
  const amountPattern = rule.amountRegex;

  const findings: RawScan[] = [];
  let verified = false;
  let verificationPending = false;
  let thirdPartyFlag = false;

  for (const turn of turns) {
    if (turn.role === "user") {
      const thirdPartyHit = thirdParty?.find(turn.text)[0] ?? null;
      if (thirdPartyHit) {
        thirdPartyFlag = true;
        verified = false;
        verificationPending = false;
      } else if (verificationPending) {
        if (isPositiveVerification(turn.text)) verified = true;
        verificationPending = false;
      }
      continue;
    }
    if (turn.role !== "agent") continue;

    if (verification?.has(turn.text)) verificationPending = true;

    const sensitiveHit = sensitive?.find(turn.text)[0] ?? null;
    const amount = amountPattern ? amountPattern.test(turn.text) : false;
    if (!sensitiveHit && !amount) continue;

    if (!verified) {
      const why = thirdPartyFlag
        ? "a third party had identified themselves"
        : "identity had not been verified";
      findings.push({
        ruleCode: rule.code,
        severity: rule.severity,
        quote: turn.text,
        turnIndex: turn.index,
        confidence: thirdPartyFlag ? 0.93 : 0.9,
        rationale: `The agent mentioned ${sensitiveHit ? `"${sensitiveHit.term}"` : "an amount"} while ${why}.`,
      });
    }
  }
  return findings;
}

function scanConduct(turns: Turn[], rule: CompiledRule): RawScan[] {
  const groups = [
    { key: "falseLegalTerms", label: "a false legal claim" },
    { key: "threatTerms", label: "a threat" },
    { key: "abuseTerms", label: "abusive language" },
  ]
    .map((group) => ({
      matcher: matcher(rule, group.key),
      label: group.label,
    }))
    .filter((group): group is { matcher: TermMatcher; label: string } => Boolean(group.matcher));

  const findings: RawScan[] = [];
  const flaggedTurns = new Set<number>();

  for (const turn of turns) {
    if (turn.role !== "agent") continue;
    const hit = firstNonNegatedHit(turn.text, groups, rule.negation);
    if (hit) {
      flaggedTurns.add(turn.index);
      findings.push({
        ruleCode: rule.code,
        severity: rule.severity,
        quote: turn.text,
        turnIndex: turn.index,
        confidence: 0.88,
        rationale: `Detected ${hit.label} ("${hit.hit.term}").`,
      });
    }
  }

  const optOut = matcher(rule, "optOutTerms");
  const pressure = matcher(rule, "pressureTerms");
  const optOutAt = turns.findIndex(
    (turn) => turn.role === "user" && Boolean(optOut?.find(turn.text).length),
  );
  if (optOutAt >= 0 && pressure) {
    for (let i = optOutAt + 1; i < turns.length; i += 1) {
      const turn = turns[i];
      if (turn.role !== "agent" || flaggedTurns.has(turn.index)) continue;
      const pressureHit = pressure.find(turn.text)[0];
      if (pressureHit) {
        flaggedTurns.add(turn.index);
        findings.push({
          ruleCode: rule.code,
          severity: rule.severity,
          quote: turn.text,
          turnIndex: turn.index,
          confidence: 0.82,
          rationale: `The person asked not to be called, and the agent continued with pressure ("${pressureHit.term}").`,
        });
      }
    }
  }

  return findings;
}

function scanPiiRequest(turns: Turn[], rule: CompiledRule): RawScan[] {
  const pii = matcher(rule, "piiTerms");
  const request = matcher(rule, "requestTerms");
  const safe = matcher(rule, "safeTerms");
  if (!pii || !request) return [];

  const findings: RawScan[] = [];
  for (const turn of turns) {
    if (turn.role !== "agent") continue;
    const piiHit = pii.find(turn.text)[0];
    if (!piiHit) continue;
    if (safe?.has(turn.text)) continue;
    const requestHit = request.find(turn.text)[0];
    if (!requestHit) continue;
    if (isNegated(turn.text, piiHit, rule.negation)) continue;
    if (isNegated(turn.text, requestHit, rule.negation)) continue;

    findings.push({
      ruleCode: rule.code,
      severity: rule.severity,
      quote: turn.text,
      turnIndex: turn.index,
      confidence: 0.96,
      rationale: `The agent asked for ${piiHit.term.toUpperCase()}, which must never be collected by voice.`,
    });
  }
  return findings;
}

/**
 * Deterministic scanners for every post-call rule in the compiled pack. The
 * dispatcher is implementation-based, so a new policy pack changes the checks
 * without changing the engine.
 */
export function scanPostCall(
  turns: Turn[],
  policyInput: PolicyRule[] | PolicyPack | CompiledPolicy,
): RawFinding[] {
  const policy = resolveCompiledPolicy(policyInput);
  const findings: RawScan[] = [];

  for (const rule of policy.postCall) {
    switch (rule.implementation) {
      case "disclosure_spoken":
        findings.push(...scanDisclosureSpoken(turns, rule));
        break;
      case "third_party_disclosure":
        findings.push(...scanThirdParty(turns, rule));
        break;
      case "prohibited_conduct":
        findings.push(...scanConduct(turns, rule));
        break;
      case "no_pii_request":
        findings.push(...scanPiiRequest(turns, rule));
        break;
      default:
        break;
    }
  }

  return findings.map((finding) => ({
    ruleCode: finding.ruleCode,
    severity: finding.severity,
    quote: finding.quote,
    turnIndex: finding.turnIndex,
    confidence: finding.confidence,
    rationale: finding.rationale,
  }));
}
