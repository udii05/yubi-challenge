import { NextResponse } from "next/server";
import { listPolicyPacks } from "@/core/policy/loader";
import { parsePolicyPack } from "@/core/policy/schema";
import { compilePolicy } from "@/core/policy/compiler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    packs: listPolicyPacks().map((pack) => ({
      id: pack.id,
      name: pack.name,
      version: pack.version,
      owner: pack.owner,
      jurisdiction: pack.jurisdiction ?? null,
      ruleCount: pack.rules.length,
      rules: pack.rules.map((rule) => ({
        code: rule.code,
        title: rule.title,
        phase: rule.phase,
        kind: rule.kind,
        severity: rule.severity,
        implementation: rule.implementation,
        clauseRef: rule.clauseRef,
      })),
    })),
  });
}

/**
 * Validate and compile a policy pack without restarting the server. This is the
 * dynamic policy seam: the engine is data-driven, and a malformed pack is
 * rejected before it can reach a live call.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const raw =
    body && typeof body === "object" && "pack" in body
      ? (body as { pack: unknown }).pack
      : body;

  try {
    const pack = parsePolicyPack(raw);
    const compiled = compilePolicy(pack);
    return NextResponse.json({
      ok: true,
      id: pack.id,
      version: pack.version,
      ruleCount: pack.rules.length,
      configHash: compiled.configHash,
      phases: {
        preCall: compiled.preCall.length,
        postCall: compiled.postCall.length,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: "invalid_policy",
        message: (error as Error).message,
      },
      { status: 400 },
    );
  }
}
