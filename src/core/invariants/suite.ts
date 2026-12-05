import type {
  Campaign,
  Contact,
  InvariantResult,
  PolicyPack,
  PolicyRule,
} from "../types";
import type { CompiledPolicy } from "../policy/compiler";
import { evaluateGate } from "../gate";
import { auditDeterministic } from "../audit";
import { StreamingAuditor } from "../audit/streaming";
import { AsyncPool, QueueFullError } from "../queue/pool";
import { generateCall } from "../corpus/generator";
import { sha256 } from "../evidence/hash";
import { invariantName } from "./registry";

type PolicyInput = PolicyRule[] | PolicyPack | CompiledPolicy;

function result(id: InvariantResult["id"], ok: boolean, detail: string): InvariantResult {
  return { id, name: invariantName(id), ok, detail, checkedAt: new Date().toISOString() };
}

export function checkBreakerOrder(policyInput: PolicyInput): InvariantResult {
  const contact: Contact = {
    id: "inv-contact",
    name: "Invariant Contact",
    phoneMasked: "+91 98•••••000",
    phoneHash: sha256("+919800000000"),
    timeZone: "Asia/Kolkata",
    consentStatus: "granted",
    consentCapturedAt: "2026-11-01T00:00:00.000Z",
    dndStatus: "clean",
    attempts: [],
    blocked: false,
  };
  const campaign: Campaign = {
    id: "inv-campaign",
    name: "Invariant campaign",
    client: "Test",
    agentName: "Aarav",
    status: "active",
    script: "Namaste, main ek AI assistant hoon.",
    policyId: "inv",
    contactIds: [contact.id],
    createdAt: "2026-11-01T00:00:00.000Z",
  };
  const now = new Date("2026-12-01T05:30:00.000Z"); // 11:00 IST

  const active = evaluateGate({ contact, campaign, rules: policyInput, now });
  const paused = evaluateGate({
    contact,
    campaign: { ...campaign, status: "paused", pauseReason: "Critical finding." },
    rules: policyInput,
    now,
  });
  const blocked = evaluateGate({
    contact: { ...contact, blocked: true, blockReason: "Critical finding." },
    campaign,
    rules: policyInput,
    now,
  });

  const ok = active.decision === "allow" && paused.decision === "deny" && blocked.decision === "deny";
  return result(
    "I5_BREAKER_ORDER",
    ok,
    ok
      ? "Active campaign allowed; paused campaign and blocked contact both denied before dial."
      : `Breaker ordering failed: active=${active.decision}, paused=${paused.decision}, blocked=${blocked.decision}.`,
  );
}

export function checkStreamBatchEquivalence(policyInput: PolicyInput, samples = 24): InvariantResult {
  let prefixes = 0;
  for (let index = 0; index < samples; index += 1) {
    const call = generateCall(index, 1337);
    const base = { ...call, turns: [] };
    const auditor = new StreamingAuditor(base, policyInput);

    for (const turn of call.turns) {
      const streamed = auditor.addTurn(turn);
      const prefix = call.turns.slice(0, turn.index + 1);
      const batch = auditDeterministic({ ...call, turns: prefix }, policyInput);
      prefixes += 1;
      if (streamed.findingsHash !== batch.findingsHash) {
        return result(
          "I8_STREAM_BATCH_EQ",
          false,
          `Prefix mismatch on ${call.id} after turn ${turn.index}: stream ${streamed.findingsHash.slice(0, 10)}… vs batch ${batch.findingsHash.slice(0, 10)}….`,
        );
      }
    }
  }
  return result(
    "I8_STREAM_BATCH_EQ",
    true,
    `${prefixes} prefixes across ${samples} calls: streaming findings hashes match batch exactly.`,
  );
}

export async function checkBackpressure(): Promise<InvariantResult> {
  const pool = new AsyncPool(1, 1);
  const task = () => new Promise<void>((resolve) => setTimeout(resolve, 15));
  const settled = await Promise.allSettled([pool.submit(task), pool.submit(task), pool.submit(task)]);
  await pool.drain();
  const metrics = pool.metrics();
  const rejected = settled.filter(
    (entry) => entry.status === "rejected" && entry.reason instanceof QueueFullError,
  ).length;
  const completed = settled.filter((entry) => entry.status === "fulfilled").length;
  const ok = rejected === 1 && completed === 2 && metrics.dropped === 0;
  return result(
    "I9_NO_SILENT_DROP",
    ok,
    ok
      ? "Bounded pool rejected overflow with QueueFullError; zero dropped work."
      : `Backpressure failed: rejected=${rejected}, completed=${completed}, dropped=${metrics.dropped}.`,
  );
}

export function checkLatency(p99: number, budgetMs: number): InvariantResult {
  const ok = p99 <= budgetMs;
  return result(
    "I10_LATENCY_BUDGET",
    ok,
    ok
      ? `p99 ${p99.toFixed(2)}ms is inside the ${budgetMs}ms per-call deterministic budget.`
      : `p99 ${p99.toFixed(2)}ms exceeds the ${budgetMs}ms per-call deterministic budget.`,
  );
}

export function checkDeterminism(policyInput: PolicyInput, samples = 100): InvariantResult {
  let mismatches = 0;
  for (let index = 0; index < samples; index += 1) {
    const call = generateCall(index, 7);
    const first = auditDeterministic(call, policyInput);
    const second = auditDeterministic(call, policyInput);
    if (first.findingsHash !== second.findingsHash) mismatches += 1;
  }
  return result(
    "I3_DETERMINISTIC",
    mismatches === 0,
    `${samples - mismatches}/${samples} calls produced an identical findings hash on a second audit.`,
  );
}
