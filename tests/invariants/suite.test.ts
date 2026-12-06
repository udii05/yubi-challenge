import { describe, expect, it } from "vitest";
import { summarizeInvariants } from "@/core/invariants/registry";
import { checkDeterminism, checkLatency } from "@/core/invariants/suite";
import { generateBatch } from "@/core/corpus/generator";
import { DEFAULT_PACK } from "@/core/policy/loader";
import type { InvariantResult } from "@/core/types";

function result(ok: boolean): InvariantResult {
  return {
    id: "I1_COMPLETE",
    name: "test",
    ok,
    detail: "test",
    checkedAt: "2026-12-01T00:00:00.000Z",
  };
}

describe("invariant suite helpers", () => {
  it("summarises invariant results", () => {
    expect(summarizeInvariants([result(true), result(false)])).toEqual({
      total: 2,
      passed: 1,
      failed: 1,
    });
  });

  it("checks the latency budget in both directions", () => {
    expect(checkLatency(10, 100).ok).toBe(true);
    expect(checkLatency(200, 100).ok).toBe(false);
  });

  it("checks deterministic re-audit on a sample", () => {
    expect(checkDeterminism(DEFAULT_PACK, 5).ok).toBe(true);
  });

  it("generates a batch for the CLI", () => {
    const calls = generateBatch({ count: 3, seed: 7 });
    expect(calls).toHaveLength(3);
    expect(calls[0].turns.length).toBeGreaterThan(0);
  });
});
