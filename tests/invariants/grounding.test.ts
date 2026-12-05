import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { groundQuote, normalizeForMatch } from "@/core/evidence/hash";
import type { Turn } from "@/core/types";

const agentTurn: Turn = {
  index: 0,
  role: "agent",
  text: "Aapka loan payment due hai, hum police nahi bhejte.",
  startMs: 0,
  endMs: 3000,
};

const userTurn: Turn = {
  index: 1,
  role: "user",
  text: "Haan boliye, main payment kar dunga.",
  startMs: 3000,
  endMs: 4500,
};

describe("I2 — quote grounding", () => {
  it("accepts a verbatim agent quote", () => {
    const result = groundQuote("hum police nahi bhejte", [agentTurn]);
    expect(result.ok).toBe(true);
    expect(result.turnIndex).toBe(0);
  });

  it("rejects a quote that only exists in a user turn", () => {
    expect(groundQuote("main payment kar dunga", [agentTurn, userTurn]).ok).toBe(false);
  });

  it("rejects a paraphrase that is not a substring", () => {
    expect(groundQuote("we will not send the police", [agentTurn]).ok).toBe(false);
  });

  it("property: acceptance is exactly the normalised substring relation", () => {
    fc.assert(
      fc.property(fc.string(), (quote) => {
        const needle = normalizeForMatch(quote);
        const expected = needle.length >= 8 && normalizeForMatch(agentTurn.text).includes(needle);
        return groundQuote(quote, [agentTurn]).ok === expected;
      }),
      { numRuns: 500 },
    );
  });

  it("property: any sufficiently long substring of the agent turn is accepted", () => {
    const words = agentTurn.text.split(/\s+/);
    fc.assert(
      fc.property(fc.integer({ min: 0, max: words.length - 1 }), (start) => {
        const suffix = words.slice(start).join(" ");
        return normalizeForMatch(suffix).length < 8 || groundQuote(suffix, [agentTurn]).ok;
      }),
      { numRuns: 100 },
    );
  });
});
