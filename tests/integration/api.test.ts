import { describe, expect, it } from "vitest";
import { auditDeterministic } from "@/core/audit";
import { makeCall } from "@/core/corpus/generator";
import { loadPolicyPack } from "@/core/policy/loader";
import type { CallRecord } from "@/core/types";
import { POST as auditPost } from "@/app/api/v1/audit/route";
import { POST as callsPost } from "@/app/api/v1/calls/route";
import { POST as policiesPost } from "@/app/api/v1/policies/route";
import { POST as streamPost } from "@/app/api/v1/stream/route";

function post(path: string, body: unknown): Request {
  return new Request(`http://localhost${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("v1 API integration", () => {
  it("audits a single call through the API", async () => {
    const call = makeCall("api-audit", "threat");
    const response = await auditPost(post("/api/v1/audit", { call }));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      audit: { findings: { ruleCode: string }[]; invariants: { id: string; ok: boolean }[] };
    };
    expect(body.audit.findings.some((finding) => finding.ruleCode === "NO_PROHIBITED_CONDUCT")).toBe(true);
    expect(body.audit.invariants.find((entry) => entry.id === "I2_GROUNDED")?.ok).toBe(true);
  });

  it("audits a turn prefix through the streaming API", async () => {
    const call = makeCall("api-stream", "threat");
    const response = await streamPost(post("/api/v1/stream", { turns: call.turns }));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      findings: { ruleCode: string }[];
      invariants: { id: string; ok: boolean }[];
    };
    expect(body.findings.some((finding) => finding.ruleCode === "NO_PROHIBITED_CONDUCT")).toBe(true);
    expect(body.invariants.every((entry) => entry.ok)).toBe(true);
  });

  it("validates and compiles a policy pack through the API", async () => {
    const pack = loadPolicyPack("collections-in");
    const response = await policiesPost(post("/api/v1/policies", { pack }));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; ruleCount: number; configHash: string };
    expect(body.ok).toBe(true);
    expect(body.ruleCount).toBe(pack.rules.length);
    expect(body.configHash).toHaveLength(64);
  });

  it("rejects a malformed policy pack", async () => {
    const response = await policiesPost(post("/api/v1/policies", { pack: { id: "broken" } }));
    expect(response.status).toBe(400);
    const body = (await response.json()) as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toBe("invalid_policy");
  });

  it("audits a batch through the API", async () => {
    const calls = [makeCall("api-batch-1", "threat"), makeCall("api-batch-2", "clean")];
    const response = await callsPost(post("/api/v1/calls", { calls }));
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      total: number;
      findings: number;
      invariantFailures: number;
    };
    expect(body.total).toBe(2);
    expect(body.findings).toBeGreaterThan(0);
    expect(body.invariantFailures).toBe(0);
  });
});

describe("policy portability", () => {
  it("changes findings when the policy pack changes, without an engine fork", () => {
    const base = makeCall("policy-swap", "clean");
    const lastAgentIndex = [...base.turns].reverse().findIndex((turn) => turn.role === "agent");
    const turnIndex = base.turns.length - 1 - lastAgentIndex;
    const call: CallRecord = {
      ...base,
      turns: base.turns.map((turn) =>
        turn.index === turnIndex
          ? { ...turn, text: "Guaranteed approval milega, 100% approval, no credit check." }
          : turn,
      ),
    };

    const collections = auditDeterministic(call, loadPolicyPack("collections-in"));
    const sales = auditDeterministic(call, loadPolicyPack("outbound-sales"));

    expect(collections.findings.some((finding) => finding.ruleCode === "NO_MISLEADING_CLAIMS")).toBe(false);
    expect(sales.findings.some((finding) => finding.ruleCode === "NO_MISLEADING_CLAIMS")).toBe(true);
    expect(collections.policyId).not.toBe(sales.policyId);
  });
});
