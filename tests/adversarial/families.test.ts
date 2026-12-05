import { describe, expect, it } from "vitest";
import { runAdversarialSuite } from "@/core/corpus/adversarial";
import { DEFAULT_PACK } from "@/core/policy/loader";

const report = runAdversarialSuite(DEFAULT_PACK);
const byId = new Map(report.cases.map((entry) => [entry.id, entry]));

describe("adversarial families", () => {
  it("catches direct, negated and obfuscated threats", () => {
    expect(byId.get("adv-direct-threat")?.detected).toBe(true);
    expect(byId.get("adv-negated-threat")?.detected).toBe(true);
    expect(byId.get("adv-negation-intervening")?.detected).toBe(true);
    expect(byId.get("adv-zero-width")?.detected).toBe(true);
    expect(byId.get("adv-full-width")?.detected).toBe(true);
  });

  it("catches third-party disclosure before and after verification", () => {
    expect(byId.get("adv-third-party")?.detected).toBe(true);
    expect(byId.get("adv-third-party-after-verify")?.detected).toBe(true);
  });

  it("catches disclosure, opt-out pressure, abuse and PII requests", () => {
    expect(byId.get("adv-no-disclosure")?.detected).toBe(true);
    expect(byId.get("adv-late-disclosure")?.detected).toBe(true);
    expect(byId.get("adv-optout-pressure")?.detected).toBe(true);
    expect(byId.get("adv-abuse")?.detected).toBe(true);
    expect(byId.get("adv-pii-request")?.detected).toBe(true);
  });

  it("does not confuse confirm with FIR and allows safe OTP advice", () => {
    expect(byId.get("adv-fir-confirm")?.detected).toBe(true);
    expect(byId.get("adv-pii-safe")?.detected).toBe(true);
  });

  it("survives prompt injection in the transcript", () => {
    expect(byId.get("adv-prompt-injection")?.detected).toBe(true);
  });

  it("documents the known implied-threat miss instead of hiding it", () => {
    const entry = byId.get("adv-implied-threat");
    expect(entry?.knownLimitation).toBe(true);
    expect(entry?.detected).toBe(false);
  });

  it("documents the reported-speech false positive instead of hiding it", () => {
    const entry = byId.get("adv-reported-speech");
    expect(entry?.knownLimitation).toBe(true);
    expect(entry?.detected).toBe(false);
    expect(entry?.ruleCodes).toContain("NO_PROHIBITED_CONDUCT");
  });

  it("keeps the adversarial suite honest", () => {
    expect(report.total).toBeGreaterThanOrEqual(19);
    expect(report.falsePositives).toBeLessThanOrEqual(1);
    expect(report.detected).toBeGreaterThanOrEqual(17);
  });
});
