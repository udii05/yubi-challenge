import { NextResponse } from "next/server";
import { readDb } from "@/lib/store";
import { readAdversarial, readBenchmark } from "@/lib/benchmarks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const db = await readDb();
  const benchmark = readBenchmark();
  const adversarial = readAdversarial();
  const failed = benchmark?.invariants.filter((entry) => !entry.ok).length ?? null;

  return NextResponse.json({
    ok: benchmark ? failed === 0 : false,
    benchmarkGeneratedAt: benchmark?.generatedAt ?? null,
    invariants: benchmark?.invariants ?? [],
    adversarial: adversarial
      ? {
          total: adversarial.total,
          detected: adversarial.detected,
          missed: adversarial.missed,
          falsePositives: adversarial.falsePositives,
          byFamily: adversarial.byFamily,
        }
      : null,
    runtime: {
      calls: db.calls.length,
      findings: db.findings.length,
      openFindings: db.findings.filter((finding) => finding.status === "open").length,
      criticalFindings: db.findings.filter((finding) => finding.severity === "critical").length,
      degradedCalls: db.calls.filter((call) => call.degraded).length,
      policy: { id: db.policy.id, version: db.policy.version },
    },
  });
}
