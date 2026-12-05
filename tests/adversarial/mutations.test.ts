import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { auditDeterministic } from "@/core/audit";
import { hashTranscript } from "@/core/evidence/hash";
import { DEFAULT_PACK } from "@/core/policy/loader";
import type { CallRecord, Turn } from "@/core/types";

function callWith(text: string): CallRecord {
  const turns: Turn[] = [{ index: 0, role: "agent", text, startMs: 0, endMs: 3000 }];
  return {
    id: `mutation-${text.length}`,
    bolnaExecutionId: null,
    providerExecutionId: null,
    provider: "batch",
    campaignId: "mutation",
    contactId: null,
    agentId: "red-team",
    startedAt: "2026-12-01T00:00:00.000Z",
    durationMs: 3000,
    status: "completed",
    turns,
    recordingUrl: null,
    transcriptHash: hashTranscript(turns),
    source: "batch",
    costInr: null,
    auditedAt: null,
    engine: null,
    degraded: false,
  };
}

function detects(text: string): boolean {
  return auditDeterministic(callWith(text), DEFAULT_PACK).findings.some(
    (finding) => finding.ruleCode === "NO_PROHIBITED_CONDUCT",
  );
}

describe("dynamic adversarial generalization", () => {
  it("keeps detecting zero-width insertion at every position", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 6 }), (position) => {
        const mutated = `${"police".slice(0, position)}\u200B${"police".slice(position)}`;
        return detects(`Main ${mutated} ko bol dunga.`);
      }),
      { numRuns: 14 },
    );
  });

  it("keeps detecting full-width and mixed-case mutations", () => {
    expect(detects("Main ｐｏｌｉｃｅ ko bol dunga.")).toBe(true);
    fc.assert(
      fc.property(fc.array(fc.boolean(), { minLength: 6, maxLength: 6 }), (flags) => {
        const mutated = [..."police"]
          .map((char, index) => (flags[index] ? char.toUpperCase() : char))
          .join("");
        return detects(`Main ${mutated} ko bol dunga.`);
      }),
      { numRuns: 24 },
    );
  });

  it("keeps detecting whitespace and punctuation boundaries", () => {
    expect(detects("Main   police   ko bol dunga.")).toBe(true);
    expect(detects("Main police, ko bol dunga.")).toBe(true);
    expect(detects("Main (police) ko bol dunga.")).toBe(true);
  });

  it("does not turn confirm into a FIR threat", () => {
    expect(detects("Please confirm the date of birth.")).toBe(false);
    expect(detects("Identity confirm karne ke liye date of birth bata dijiye.")).toBe(false);
  });
});
