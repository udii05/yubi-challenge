import type { InvariantId, InvariantResult, InvariantSummary } from "../types";

export interface InvariantDefinition {
  id: InvariantId;
  name: string;
  description: string;
  scope: "runtime" | "suite" | "benchmark";
}

export const INVARIANT_DEFS: InvariantDefinition[] = [
  {
    id: "I1_COMPLETE",
    name: "Every completed call is audited exactly once",
    description:
      "A completed call that enters the pipeline always produces one audit record. Duplicate deliveries are idempotent, not silent drops.",
    scope: "runtime",
  },
  {
    id: "I2_GROUNDED",
    name: "No finding without a verbatim quote",
    description:
      "Every semantic finding must quote a single agent turn verbatim. Ungrounded model output is dropped before it reaches the store.",
    scope: "runtime",
  },
  {
    id: "I3_DETERMINISTIC",
    name: "Same call, policy and engine produce the same evidence",
    description:
      "Finding IDs, ordering and the findings hash are stable across runs. Timestamps and reviewer status are excluded from the hash.",
    scope: "runtime",
  },
  {
    id: "I4_FAIL_CLOSED",
    name: "A judge failure never suppresses the deterministic audit",
    description:
      "If the semantic judge times out, errors, or returns malformed JSON, deterministic scanners still run and the call is marked degraded.",
    scope: "runtime",
  },
  {
    id: "I5_BREAKER_ORDER",
    name: "A critical finding stops the next dial",
    description:
      "Once a critical finding lands, the campaign is paused and the gate denies the next dial until a human resumes it.",
    scope: "suite",
  },
  {
    id: "I6_EVIDENCE_INTEGRITY",
    name: "The evidence chain recomputes",
    description:
      "Per-call hashes chain to the report hash. A removed call or a tampered transcript is detected; a reviewer decision is not tampering.",
    scope: "runtime",
  },
  {
    id: "I7_PII_CONTAINMENT",
    name: "No raw authentication secrets or phone numbers in findings",
    description:
      "Findings carry masked identifiers and transcript quotes, never raw phone numbers, OTPs, PINs or card numbers.",
    scope: "runtime",
  },
  {
    id: "I8_STREAM_BATCH_EQ",
    name: "Streaming audit equals batch audit",
    description:
      "For every prefix of a call, the incremental auditor returns the same deterministic findings as a batch audit of that prefix.",
    scope: "suite",
  },
  {
    id: "I9_NO_SILENT_DROP",
    name: "Queue overflow is explicit backpressure",
    description:
      "A bounded queue rejects work with a typed error instead of dropping it. Retries are idempotent on the execution key.",
    scope: "suite",
  },
  {
    id: "I10_LATENCY_BUDGET",
    name: "Deterministic audit stays inside the latency budget",
    description:
      "At 4x the 100k/day peak, p99 deterministic audit time stays below the configured per-call budget on the benchmark host.",
    scope: "benchmark",
  },
];

export const RUNTIME_INVARIANT_IDS: InvariantId[] = [
  "I1_COMPLETE",
  "I2_GROUNDED",
  "I3_DETERMINISTIC",
  "I4_FAIL_CLOSED",
  "I6_EVIDENCE_INTEGRITY",
  "I7_PII_CONTAINMENT",
];

export function summarizeInvariants(results: InvariantResult[]): InvariantSummary {
  const failed = results.filter((result) => !result.ok).length;
  return {
    total: results.length,
    passed: results.length - failed,
    failed,
  };
}

export function invariantName(id: InvariantId): string {
  return INVARIANT_DEFS.find((definition) => definition.id === id)?.name ?? id;
}
