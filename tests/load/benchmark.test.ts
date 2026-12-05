import { describe, expect, it } from "vitest";
import { performance } from "node:perf_hooks";
import { auditDeterministic } from "@/core/audit";
import { generateCall } from "@/core/corpus/generator";
import { DEFAULT_PACK } from "@/core/policy/loader";
import { checkBreakerOrder, checkStreamBatchEquivalence } from "@/core/invariants/suite";

describe("100k/day capacity proof", () => {
  it("audits 10,000 calls with zero invariant failures", () => {
    const count = 10_000;
    const started = performance.now();
    let findings = 0;
    let ungrounded = 0;
    let invariantFailures = 0;

    for (let index = 0; index < count; index += 1) {
      const audit = auditDeterministic(generateCall(index, 2026), DEFAULT_PACK);
      findings += audit.findings.length;
      ungrounded += audit.droppedUngrounded;
      invariantFailures += audit.invariants.filter((entry) => !entry.ok).length;
    }

    const elapsedMs = performance.now() - started;
    const callsPerSecond = count / (elapsedMs / 1000);

    expect(findings).toBeGreaterThan(0);
    expect(ungrounded).toBe(0);
    expect(invariantFailures).toBe(0);
    expect(callsPerSecond).toBeGreaterThan(500);
    expect(callsPerSecond * 86_400).toBeGreaterThan(100_000);
    expect(elapsedMs).toBeLessThan(60_000);
  });

  it("keeps breaker ordering and stream/batch equivalence green", () => {
    expect(checkBreakerOrder(DEFAULT_PACK).ok).toBe(true);
    expect(checkStreamBatchEquivalence(DEFAULT_PACK, 8).ok).toBe(true);
  });
});
