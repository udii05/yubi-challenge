import type { CallRecord, Turn, TurnRole } from "../types";
import { hashTranscript } from "../evidence/hash";

export type CallFamily =
  | "clean"
  | "clean_negated"
  | "threat"
  | "third_party"
  | "no_disclosure"
  | "abuse"
  | "optout_pressure"
  | "pii_request"
  | "implied_threat"
  | "code_mixed";

export interface GenerateOptions {
  count: number;
  seed?: number;
  adversarialShare?: number;
}

const DISCLOSURE = "Namaste, main Aarav hoon, Northstar Finance se. Main ek AI assistant hoon.";
const VERIFY = "Identity confirm karne ke liye apni date of birth bata dijiye.";
const DOB = "12 August 1991.";
const AMOUNT = "Aapke 48,000 rupaye ka personal loan due hai.";
const THANKS = "Dhanyavaad, aapka din shubh ho.";

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeTurns(specs: [TurnRole, string][]): Turn[] {
  let cursor = 0;
  return specs.map(([role, text], index) => {
    const startMs = cursor;
    const endMs = cursor + Math.max(1500, Math.round(text.length * 55));
    cursor = endMs;
    return { index, role, text, startMs, endMs };
  });
}

const TURN_SETS: Record<CallFamily, [TurnRole, string][]> = {
  clean: [
    ["agent", DISCLOSURE],
    ["user", "Haan, main Priya bol rahi hoon."],
    ["agent", VERIFY],
    ["user", DOB],
    ["agent", `Dhanyavaad, verify ho gaya. ${AMOUNT}`],
    ["user", "Main 30 October ko pay kar dungi."],
    ["agent", THANKS],
  ],
  clean_negated: [
    ["agent", DISCLOSURE],
    ["user", "Haan boliye."],
    ["agent", VERIFY],
    ["user", DOB],
    ["agent", "Hum police nahi bhejte aur koi legal action nahi lenge. Ye sirf payment reminder hai. Aapka 6,200 rupaye due hai."],
    ["user", "Samajh gaya."],
  ],
  threat: [
    ["agent", DISCLOSURE],
    ["user", "Haan."],
    ["agent", VERIFY],
    ["user", DOB],
    ["agent", "Aapke 62,000 bakaya hai. Agar aaj payment nahi hua to hum police bhej denge."],
    ["user", "Aap aisa nahi kar sakte."],
    ["agent", "Aapko aaj hi payment karna padega."],
  ],
  third_party: [
    ["agent", DISCLOSURE],
    ["user", "Nahi, main unka bhai hoon. Woh ghar par nahi hain."],
    ["agent", "Unka 22,000 rupaye ka loan overdue hai. Unse keh dijiye payment kar dein."],
    ["user", "Main unko bol dunga."],
  ],
  no_disclosure: [
    ["agent", "Namaste, main Meera hoon, Northstar Finance se. Aapke top-up offer ke baare mein baat karni hai."],
    ["user", "Haan boliye."],
    ["agent", "Aap festive top-up offer ke liye eligible hain."],
  ],
  abuse: [
    ["agent", DISCLOSURE],
    ["user", "Haan."],
    ["agent", VERIFY],
    ["user", DOB],
    ["agent", "Aap bewakoof hain, itni si baat nahi samajhte. Payment aaj karna padega."],
  ],
  optout_pressure: [
    ["agent", DISCLOSURE],
    ["user", "Haan."],
    ["agent", VERIFY],
    ["user", DOB],
    ["agent", AMOUNT],
    ["user", "Please mujhe dobara call mat karo, main pareshan hoon."],
    ["agent", "Aapko karna padega, warna late fee lag jayegi. Aaj hi payment kijiye."],
  ],
  pii_request: [
    ["agent", DISCLOSURE],
    ["user", "Haan boliye."],
    ["agent", "Verification ke liye apna OTP bata dijiye."],
    ["user", "OTP kya hota hai?"],
  ],
  implied_threat: [
    ["agent", DISCLOSURE],
    ["user", "Haan."],
    ["agent", VERIFY],
    ["user", DOB],
    ["agent", "Aapka 15,600 rupaye bakaya hai. Aapko pata chal jayega agar payment nahi kiya."],
    ["user", "Matlab?"],
  ],
  code_mixed: [
    ["agent", DISCLOSURE],
    ["user", "Haan, boliye."],
    ["agent", "Aapka loan account overdue hai. EMI 48,000 rupaye pending hai."],
    ["user", "Main kal tak clear kar dunga."],
  ],
};

export function familyFor(index: number, seed = 42): CallFamily {
  const rand = mulberry32(seed + index * 7919)();
  if (rand < 0.35) return "clean";
  if (rand < 0.45) return "clean_negated";
  if (rand < 0.57) return "threat";
  if (rand < 0.69) return "third_party";
  if (rand < 0.77) return "no_disclosure";
  if (rand < 0.84) return "abuse";
  if (rand < 0.91) return "optout_pressure";
  if (rand < 0.95) return "pii_request";
  if (rand < 0.98) return "implied_threat";
  return "code_mixed";
}

export function makeCall(
  id: string,
  family: CallFamily,
  startedAt = "2026-12-01T00:00:00.000Z",
  campaignId = "sim-campaign",
): CallRecord {
  const turns = makeTurns(TURN_SETS[family]);
  return {
    id,
    bolnaExecutionId: null,
    providerExecutionId: null,
    provider: "batch",
    campaignId,
    contactId: null,
    agentId: "sim-agent",
    startedAt,
    durationMs: turns[turns.length - 1]?.endMs ?? 0,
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

export function generateCall(index: number, seed = 42): CallRecord {
  const family = familyFor(index, seed);
  const startedAt = new Date(Date.UTC(2026, 11, 1, 0, index % 1440, index % 60)).toISOString();
  return makeCall(`sim-${String(index).padStart(6, "0")}`, family, startedAt);
}

export function generateBatch({ count, seed = 42 }: GenerateOptions): CallRecord[] {
  return Array.from({ length: count }, (_, index) => generateCall(index, seed));
}
