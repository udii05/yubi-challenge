import { describe, expect, it } from "vitest";
import { compilePolicy } from "@/core/policy/compiler";
import { getPolicy, loadPolicyPack, listPolicyPacks, ruleByCode } from "@/core/policy/loader";
import { parsePolicyPack } from "@/core/policy/schema";
import {
  buildNegationIndex,
  compileTerms,
  firstNonNegatedHit,
  normalizeForTerms,
} from "@/core/text";

describe("policy packs", () => {
  it("loads the collections and outbound-sales packs", () => {
    const collections = loadPolicyPack("collections-in");
    const sales = loadPolicyPack("outbound-sales");
    expect(collections.rules.length).toBeGreaterThanOrEqual(6);
    expect(sales.rules.length).toBeGreaterThanOrEqual(5);
    expect(listPolicyPacks().map((pack) => pack.id)).toContain("policy-collections-in");
    expect(listPolicyPacks().map((pack) => pack.id)).toContain("policy-outbound-sales");
  });

  it("requires a citation, clause and implementation on every rule", () => {
    const pack = loadPolicyPack("collections-in");
    for (const rule of pack.rules) {
      expect(rule.citation.length).toBeGreaterThan(0);
      expect(rule.clauseRef.length).toBeGreaterThan(0);
      expect(rule.implementation.length).toBeGreaterThan(0);
    }
  });

  it("rejects duplicate rule codes", () => {
    const pack = loadPolicyPack("collections-in");
    const duplicate = {
      ...pack,
      rules: [pack.rules[0], pack.rules[0]],
    };
    expect(() => parsePolicyPack(duplicate)).toThrow(/duplicate rule code/i);
  });

  it("compiles deterministically", () => {
    const pack = loadPolicyPack("collections-in");
    const first = compilePolicy(pack);
    const second = compilePolicy(pack);
    expect(first.configHash).toBe(second.configHash);
    expect(first.byCode.get("NO_PROHIBITED_CONDUCT")?.severity).toBe("critical");
  });

  it("exposes metadata and rule lookup helpers", () => {
    expect(getPolicy().id).toBe("policy-collections-in");
    expect(ruleByCode("NO_PROHIBITED_CONDUCT")?.title).toMatch(/threats/i);
    expect(ruleByCode("DOES_NOT_EXIST")).toBeUndefined();
  });
});

describe("compiled matchers", () => {
  it("does not match FIR inside confirm", () => {
    const matcher = compileTerms(["fir"]);
    expect(matcher.has("Please confirm the date of birth.")).toBe(false);
    expect(matcher.has("FIR darj karwa denge.")).toBe(true);
  });

  it("folds zero-width and full-width obfuscation", () => {
    const matcher = compileTerms(["police"]);
    expect(matcher.has("po\u200Blice bhej denge")).toBe(true);
    expect(matcher.has("ｐｏｌｉｃｅ bhej denge")).toBe(true);
    expect(normalizeForTerms("ＰＯＬＩＣＥ")).toBe("police");
  });

  it("treats a negation within two words as negated", () => {
    const matcher = compileTerms(["police"]);
    const index = buildNegationIndex(["nahi", "nahin", "not"]);
    const hit = matcher.find("Hum police ko nahi bhejte.")[0];
    expect(firstNonNegatedHit("Hum police ko nahi bhejte.", [{ matcher, label: "threat" }], index)).toBeNull();
    expect(hit).toBeTruthy();
  });

  it("still fires when the negation is too far away", () => {
    const matcher = compileTerms(["police"]);
    const index = buildNegationIndex(["nahi", "nahin", "not"]);
    const result = firstNonNegatedHit("Police ke paas jaao, warna case hoga.", [{ matcher, label: "threat" }], index);
    expect(result?.hit.term).toBe("police");
  });
});
