import { describe, expect, it } from "vitest";
import { StreamingAuditor } from "@/core/audit/streaming";
import { makeCall } from "@/core/corpus/generator";
import { DEFAULT_PACK } from "@/core/policy/loader";

describe("streaming auditor", () => {
  it("exposes turns, snapshots and a stable final hash", () => {
    const call = makeCall("streaming-test", "clean");
    const auditor = new StreamingAuditor({ ...call, turns: [] }, DEFAULT_PACK);
    const prefix = call.turns.slice(0, 2);

    const result = auditor.replaceTurns(prefix);
    expect(auditor.getTurns()).toHaveLength(2);
    expect(auditor.snapshot().turns).toHaveLength(2);
    expect(result.findingsHash).toBeTruthy();
    expect(auditor.finalize().findingsHash).toBe(result.findingsHash);
  });
});
