import { NextResponse } from "next/server";
import { z } from "zod";
import { auditCall, auditDeterministic, isCritical } from "@/core/audit";
import { toCallRecord } from "@/core/ingest";
import { loadPolicyPack } from "@/core/policy/loader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  calls: z.array(z.unknown()).min(1).max(1000),
  policyId: z.string().optional(),
  engine: z.enum(["heuristic", "llm"]).optional(),
  includeFindings: z.boolean().optional(),
});

/**
 * Stateless batch audit. This is the framework edge: a customer posts canonical
 * (or adapter-normalised) calls, and gets evidence plus invariant results back.
 * Production writes the same results to the append-only evidence log.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues }, { status: 400 });
  }

  const policy = loadPolicyPack(parsed.data.policyId ?? "collections-in");
  let findings = 0;
  let critical = 0;
  let ungrounded = 0;
  let invariantFailures = 0;
  const results = [];

  for (const input of parsed.data.calls) {
    const call = toCallRecord(input);
    const audit =
      parsed.data.engine === "llm"
        ? await auditCall(call, policy, new Date(), "llm")
        : auditDeterministic(call, policy);
    findings += audit.findings.length;
    critical += audit.findings.filter((finding) => finding.severity === "critical").length;
    ungrounded += audit.droppedUngrounded;
    invariantFailures += audit.invariants.filter((entry) => !entry.ok).length;
    results.push({
      callId: call.id,
      findings: audit.findings.length,
      critical: isCritical(audit.findings),
      findingsHash: audit.findingsHash,
      engine: audit.engine,
      degraded: audit.degraded,
      invariants: audit.invariants.map((entry) => ({ id: entry.id, ok: entry.ok })),
      ...(parsed.data.includeFindings ? { detail: audit.findings } : {}),
    });
  }

  return NextResponse.json({
    policy: { id: policy.id, version: policy.version },
    total: results.length,
    findings,
    critical,
    ungrounded,
    invariantFailures,
    results,
  });
}
