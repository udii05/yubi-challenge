import { NextResponse } from "next/server";
import { listPolicyPacks } from "@/core/policy/loader";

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
