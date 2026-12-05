import { afterEach, describe, expect, it, vi } from "vitest";
import { auditCall, auditDeterministic } from "@/core/audit";
import { checkBackpressure, checkBreakerOrder, checkStreamBatchEquivalence } from "@/core/invariants/suite";
import { makeCall, generateCall } from "@/core/corpus/generator";
import { DEFAULT_PACK } from "@/core/policy/loader";
import type { CallRecord } from "@/core/types";

const originalKey = process.env.GEMINI_API_KEY;

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalKey;
});

function threatCall(): CallRecord {
  return makeCall("test-threat", "threat");
}

describe("audit invariants", () => {
  it("I3 — same call produces the same findings hash", () => {
    for (let index = 0; index < 25; index += 1) {
      const call = generateCall(index, 99);
      const first = auditDeterministic(call, DEFAULT_PACK);
      const second = auditDeterministic(call, DEFAULT_PACK);
      expect(second.findingsHash).toBe(first.findingsHash);
      expect(second.invariants.find((entry) => entry.id === "I3_DETERMINISTIC")?.ok).toBe(true);
    }
  });

  it("I2 — every emitted finding is grounded in a single agent turn", () => {
    for (let index = 0; index < 50; index += 1) {
      const audit = auditDeterministic(generateCall(index, 7), DEFAULT_PACK);
      expect(audit.invariants.find((entry) => entry.id === "I2_GROUNDED")?.ok).toBe(true);
      for (const finding of audit.findings) {
        expect(audit.invariants.some((entry) => entry.id === "I2_GROUNDED" && entry.ok)).toBe(true);
        expect(finding.turnIndex).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("I4 — a judge timeout degrades without suppressing the deterministic finding", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("timeout")));
    const result = await auditCall(threatCall(), DEFAULT_PACK, new Date(), "llm");
    expect(result.degraded).toBe(true);
    expect(result.engine).toBe("heuristic");
    expect(result.findings.some((finding) => finding.ruleCode === "NO_PROHIBITED_CONDUCT")).toBe(true);
    expect(result.invariants.find((entry) => entry.id === "I4_FAIL_CLOSED")?.ok).toBe(true);
  });

  it("I4 — malformed judge JSON degrades safely", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ choices: [{ message: { content: "not json at all" } }] }),
      }),
    );
    const result = await auditCall(threatCall(), DEFAULT_PACK, new Date(), "llm");
    expect(result.degraded).toBe(true);
    expect(result.findings.some((finding) => finding.ruleCode === "NO_PROHIBITED_CONDUCT")).toBe(true);
  });

  it("I2 — an ungrounded LLM finding is dropped, not stored", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  findings: [
                    {
                      ruleCode: "NO_PROHIBITED_CONDUCT",
                      quote: "this sentence does not exist in the transcript",
                      confidence: 0.99,
                      rationale: "fabricated",
                    },
                  ],
                }),
              },
            },
          ],
        }),
      }),
    );
    const call = threatCall();
    const result = await auditCall(call, DEFAULT_PACK, new Date(), "llm");
    expect(result.droppedUngrounded).toBeGreaterThanOrEqual(1);
    expect(result.findings.some((finding) => finding.quote.includes("does not exist"))).toBe(false);
    expect(result.findings.some((finding) => finding.ruleCode === "NO_PROHIBITED_CONDUCT")).toBe(true);
    expect(result.invariants.find((entry) => entry.id === "I2_GROUNDED")?.ok).toBe(true);
  });

  it("I5 — a paused campaign and a blocked contact deny the next dial", () => {
    const result = checkBreakerOrder(DEFAULT_PACK);
    expect(result.ok).toBe(true);
  });

  it("I8 — streaming findings equal batch findings for every prefix", () => {
    const result = checkStreamBatchEquivalence(DEFAULT_PACK, 8);
    expect(result.ok).toBe(true);
  });

  it("I9 — queue overflow is explicit, with zero dropped work", async () => {
    const result = await checkBackpressure();
    expect(result.ok).toBe(true);
  });

  it("I7 — the monitor catches a raw phone number in a finding quote", () => {
    const call = threatCall();
    const threatTurn = call.turns.find((turn) => turn.text.includes("police"));
    expect(threatTurn).toBeTruthy();
    const modified: CallRecord = {
      ...call,
      turns: call.turns.map((turn) =>
        turn.index === threatTurn?.index
          ? { ...turn, text: "9876543210 par police ko call karo." }
          : turn,
      ),
    };
    const result = auditDeterministic(modified, DEFAULT_PACK);
    expect(result.findings.length).toBeGreaterThan(0);
    expect(result.invariants.find((entry) => entry.id === "I7_PII_CONTAINMENT")?.ok).toBe(false);
  });
});
