import { NextResponse } from "next/server";
import { z } from "zod";
import { auditDeterministic } from "@/core/audit";
import { hashTranscript } from "@/core/evidence/hash";
import { loadPolicyPack } from "@/core/policy/loader";
import type { CallRecord, Turn } from "@/core/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  policyId: z.string().optional(),
  turns: z
    .array(
      z.object({
        role: z.enum(["agent", "user", "system"]),
        text: z.string().min(1).max(4000),
        startMs: z.number().nonnegative().optional(),
        endMs: z.number().nonnegative().optional(),
      }),
    )
    .min(1)
    .max(200),
});

function normalizeTurns(
  input: { role: Turn["role"]; text: string; startMs?: number; endMs?: number }[],
): Turn[] {
  let cursor = 0;
  return input.map((entry, index) => {
    const startMs = entry.startMs ?? cursor;
    const endMs = entry.endMs ?? startMs + Math.max(1200, Math.round(entry.text.length * 55));
    cursor = endMs;
    return { index, role: entry.role, text: entry.text, startMs, endMs };
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues }, { status: 400 });
  }

  const turns = normalizeTurns(parsed.data.turns);
  const policy = loadPolicyPack(parsed.data.policyId ?? "collections-in");
  const call: CallRecord = {
    id: "live-stream",
    bolnaExecutionId: null,
    providerExecutionId: null,
    provider: "generic",
    campaignId: "live",
    contactId: null,
    agentId: null,
    startedAt: new Date().toISOString(),
    durationMs: turns[turns.length - 1]?.endMs ?? 0,
    status: "completed",
    turns,
    recordingUrl: null,
    transcriptHash: hashTranscript(turns),
    source: "simulated",
    costInr: null,
    auditedAt: null,
    engine: null,
    degraded: false,
  };

  const audit = auditDeterministic(call, policy);

  return NextResponse.json({
    findings: audit.findings,
    invariants: audit.invariants,
    findingsHash: audit.findingsHash,
    engine: audit.engine,
    policy: { id: policy.id, version: policy.version },
    rules: policy.rules.map((rule) => ({
      code: rule.code,
      title: rule.title,
      severity: rule.severity,
    })),
  });
}
