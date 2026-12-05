import { NextResponse } from "next/server";
import { z } from "zod";
import { auditCall, auditDeterministic } from "@/core/audit";
import { toCallRecord } from "@/core/ingest";
import { loadPolicyPack } from "@/core/policy/loader";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  call: z.unknown(),
  policyId: z.string().optional(),
  engine: z.enum(["heuristic", "llm"]).optional(),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request", issues: parsed.error.issues }, { status: 400 });
  }

  const call = toCallRecord(parsed.data.call);
  const policy = loadPolicyPack(parsed.data.policyId ?? "collections-in");
  const audit =
    parsed.data.engine === "llm"
      ? await auditCall(call, policy, new Date(), "llm")
      : auditDeterministic(call, policy);

  return NextResponse.json({
    callId: call.id,
    policy: { id: policy.id, version: policy.version },
    audit,
  });
}
