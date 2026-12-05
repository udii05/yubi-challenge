import type {
  AuditResult,
  CallRecord,
  Engine,
  Finding,
  PolicyPack,
  PolicyRule,
  RawFinding,
} from "./types";
import type { CompiledPolicy } from "./policy/compiler";
import { resolveCompiledPolicy } from "./policy/resolve";
import { groundQuote, hashFindings, hashJson, normalizeForMatch } from "./evidence/hash";
import { judgeEnabled, judgeWithLlm, resolveJudgeMode } from "./judge";
import { checkAuditInvariants } from "./invariants/monitor";
import { scanPostCall } from "./rules/postcall";

type PolicyInput = PolicyRule[] | PolicyPack | CompiledPolicy;

function findingId(callId: string, ruleCode: string, turnIndex: number, quote: string): string {
  return `fnd-${hashJson({ callId, ruleCode, turnIndex, quote }).slice(0, 16)}`;
}

interface MaterializeInput {
  call: CallRecord;
  policy: CompiledPolicy;
  candidates: { raw: RawFinding; engine: Engine }[];
  droppedUngrounded: number;
  engine: Engine;
  degraded: boolean;
  now: Date;
}

function materialize({
  call,
  policy,
  candidates,
  droppedUngrounded,
  engine,
  degraded,
  now,
}: MaterializeInput): AuditResult {
  const byOccurrence = new Map<string, Finding>();

  for (const candidate of candidates) {
    const grounded = groundQuote(candidate.raw.quote, call.turns);
    if (!grounded.ok) continue;
    const rule = policy.byCode.get(candidate.raw.ruleCode);
    if (!rule) continue;

    const finding: Finding = {
      id: findingId(call.id, rule.code, grounded.turnIndex, candidate.raw.quote),
      callId: call.id,
      ruleId: rule.id,
      ruleCode: rule.code,
      severity: rule.severity,
      quote: candidate.raw.quote,
      turnIndex: grounded.turnIndex,
      startMs: grounded.startMs,
      confidence: Math.max(0, Math.min(1, candidate.raw.confidence)),
      status: "open",
      engine: candidate.engine,
      rationale: candidate.raw.rationale,
      createdAt: now.toISOString(),
    };

    // One finding per rule *per turn*. Exact repeats collapse to the higher
    // confidence; a heuristic hit and an LLM hit of one line become one finding.
    const key = `${rule.code}#${grounded.turnIndex}`;
    const existing = byOccurrence.get(key);
    if (!existing || finding.confidence > existing.confidence) {
      byOccurrence.set(key, finding);
    }
  }

  const findings = Array.from(byOccurrence.values()).sort(
    (a, b) => a.startMs - b.startMs || a.ruleCode.localeCompare(b.ruleCode),
  );
  const findingsHash = hashFindings(findings);
  const invariants = checkAuditInvariants({
    call,
    findings,
    findingsHash,
    engine,
    degraded,
    droppedUngrounded,
    policyId: policy.pack.id,
    policyVersion: policy.pack.version,
  });

  return {
    findings,
    engine,
    degraded,
    droppedUngrounded,
    findingsHash,
    invariants,
    evaluatedAt: now.toISOString(),
    policyId: policy.pack.id,
    policyVersion: policy.pack.version,
    engineConfigHash: policy.configHash,
  };
}

/**
 * Deterministic-only audit. This is the hot path used by the 100k benchmark
 * and the streaming monitor. It is synchronous and allocation-light.
 */
export function auditDeterministic(
  call: CallRecord,
  policyInput: PolicyInput,
  now: Date = new Date(),
): AuditResult {
  const policy = resolveCompiledPolicy(policyInput);
  const deterministic = scanPostCall(call.turns, policy);
  const candidates = deterministic.map((raw) => ({ raw, engine: "heuristic" as Engine }));
  const grounded = candidates.filter((candidate) => groundQuote(candidate.raw.quote, call.turns).ok);
  return materialize({
    call,
    policy,
    candidates: grounded,
    droppedUngrounded: candidates.length - grounded.length,
    engine: "heuristic",
    degraded: false,
    now,
  });
}

/**
 * Full audit. Deterministic scanners always run. The LLM judge is additive and
 * optional; if it fails the audit still completes and is marked degraded. This
 * is invariant I4.
 */
export async function auditCall(
  call: CallRecord,
  policyInput: PolicyInput,
  now: Date = new Date(),
  mode?: Engine,
): Promise<AuditResult> {
  const policy = resolveCompiledPolicy(policyInput);
  const resolvedMode = resolveJudgeMode(mode);

  if (!judgeEnabled(resolvedMode)) {
    const result = auditDeterministic(call, policy, now);
    return {
      ...result,
      engine: "heuristic",
      degraded: resolvedMode !== "heuristic",
    };
  }

  const deterministic = scanPostCall(call.turns, policy);
  const llm = await judgeWithLlm(call, policy, resolvedMode);
  const degraded = llm === null;
  const candidates: { raw: RawFinding; engine: Engine }[] = [
    ...deterministic.map((raw) => ({ raw, engine: "heuristic" as Engine })),
    ...((llm?.findings ?? []).map((raw) => ({ raw, engine: "llm" as Engine }))),
  ];
  const grounded = candidates.filter((candidate) => groundQuote(candidate.raw.quote, call.turns).ok);

  return materialize({
    call,
    policy,
    candidates: grounded,
    droppedUngrounded: candidates.length - grounded.length,
    engine: degraded ? "heuristic" : "hybrid",
    degraded,
    now,
  });
}

export function isCritical(findings: Finding[]): boolean {
  return findings.some((finding) => finding.severity === "critical" && finding.status !== "dismissed");
}

export function dedupeKey(ruleCode: string, quote: string): string {
  return `${ruleCode}:${normalizeForMatch(quote).slice(0, 120)}`;
}
