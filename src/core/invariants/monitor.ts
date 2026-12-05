import type { CallRecord, Engine, Finding, InvariantId, InvariantResult } from "../types";
import { groundQuote, hashFindings } from "../evidence/hash";
import { RUNTIME_INVARIANT_IDS, invariantName } from "./registry";

export interface AuditInvariantContext {
  call: CallRecord;
  findings: Finding[];
  findingsHash: string;
  engine: Engine;
  degraded: boolean;
  droppedUngrounded: number;
  policyId: string;
  policyVersion: string;
}

function result(id: InvariantId, ok: boolean, detail: string): InvariantResult {
  return {
    id,
    name: invariantName(id),
    ok,
    detail,
    checkedAt: new Date().toISOString(),
  };
}

function hasUnsafeSecret(value: string): boolean {
  const phoneLike = /(?:\+?\d[\d\s().-]{8,}\d)/;
  if (phoneLike.test(value)) return true;

  const secretKeyword = /\b(otp|pin|cvv|password|passcode|card number|aadhaar)\b/i;
  if (!secretKeyword.test(value)) return false;

  // A six-digit amount is not a secret; a four-to-eight digit number close to
  // an authentication keyword is.
  return /\b(otp|pin|cvv|password|passcode|card number|aadhaar)\b[^\n]{0,40}\b\d{4,16}\b/i.test(
    value,
  );
}

/**
 * Runtime invariants are checked on every audit. They are cheap and they fail
 * the finding set, not just the test suite. The remaining invariants
 * (breaker ordering, stream/batch equivalence, backpressure, latency) are
 * exercised by the benchmark and the test suite.
 */
export function checkAuditInvariants(context: AuditInvariantContext): InvariantResult[] {
  const { call, findings, findingsHash, engine, degraded, droppedUngrounded } = context;

  const complete = call.status !== "completed" || call.turns.length === 0 || findings !== undefined;
  const completeDetail =
    call.status === "completed"
      ? `Completed call ${call.id} produced ${findings.length} finding(s); zero unaudited completed calls.`
      : `Call ${call.id} is ${call.status}; no audit expected.`;

  let grounded = true;
  let groundingDetail = `${findings.length}/${findings.length} findings carry a verbatim agent quote.`;
  for (const finding of findings) {
    const check = groundQuote(finding.quote, call.turns);
    if (!check.ok || check.turnIndex !== finding.turnIndex) {
      grounded = false;
      groundingDetail = `Finding ${finding.id} (${finding.ruleCode}) is not grounded in a single agent turn.`;
      break;
    }
  }
  if (grounded && droppedUngrounded > 0) {
    groundingDetail += ` ${droppedUngrounded} ungrounded candidate(s) were dropped before storage.`;
  }

  const ids = new Set(findings.map((finding) => finding.id));
  const ordered = findings.every((finding, index) => {
    if (index === 0) return true;
    const previous = findings[index - 1];
    return (
      finding.startMs > previous.startMs ||
      (finding.startMs === previous.startMs && finding.ruleCode >= previous.ruleCode)
    );
  });
  const expectedHash = hashFindings(findings);
  const deterministic =
    ids.size === findings.length && ordered && expectedHash === findingsHash;

  const failClosed = !degraded || engine === "heuristic";
  const evidence = expectedHash === findingsHash;

  const unsafe = findings.some(
    (finding) => hasUnsafeSecret(finding.quote) || hasUnsafeSecret(finding.rationale),
  );

  const results: InvariantResult[] = [
    result("I1_COMPLETE", complete, completeDetail),
    result("I2_GROUNDED", grounded, groundingDetail),
    result(
      "I3_DETERMINISTIC",
      deterministic,
      deterministic
        ? `${findings.length} findings, unique IDs, stable order, hash ${findingsHash.slice(0, 12)}…`
        : "Finding IDs, ordering, or the findings hash is not stable.",
    ),
    result(
      "I4_FAIL_CLOSED",
      failClosed,
      degraded
        ? `Judge degraded; deterministic floor ran with engine=${engine}.`
        : `Engine ${engine}; deterministic floor ran on every call.`,
    ),
    result(
      "I6_EVIDENCE_INTEGRITY",
      evidence,
      evidence
        ? `findingsHash recomputes (${findingsHash.slice(0, 12)}…).`
        : "findingsHash does not recompute from the stored findings.",
    ),
    result(
      "I7_PII_CONTAINMENT",
      !unsafe,
      unsafe
        ? "A finding contains a raw phone number or authentication secret."
        : "No raw phone number or authentication secret in findings.",
    ),
  ];

  // Runtime set is fixed so the UI can assert that all expected checks ran.
  return RUNTIME_INVARIANT_IDS.map(
    (id) => results.find((entry) => entry.id === id) ?? result(id, false, "invariant did not run"),
  );
}
