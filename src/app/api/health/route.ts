import { NextResponse } from "next/server";
import { readDb, dbPath } from "@/lib/store";
import { hasApiKey, judgeProvider } from "@/lib/judge";
import { bolnaConfigured } from "@/lib/bolna";
import { readAdversarial, readBenchmark } from "@/lib/benchmarks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const db = await readDb();
  const benchmark = readBenchmark();
  const adversarial = readAdversarial();
  const mode = db.settings?.judgeMode ?? "heuristic";
  const failed = benchmark?.invariants.filter((entry) => !entry.ok).length ?? null;

  return NextResponse.json({
    ok: benchmark ? failed === 0 : true,
    version: "2.0.0",
    judge: mode !== "heuristic" && hasApiKey() ? "semantic" : "heuristic",
    judgeMode: mode,
    judgeProvider: judgeProvider(),
    bolnaConfigured: bolnaConfigured(),
    policy: { id: db.policy.id, version: db.policy.version },
    invariants: benchmark
      ? { checked: benchmark.invariants.length, failed, generatedAt: benchmark.generatedAt }
      : { checked: 0, failed: null, generatedAt: null },
    adversarial: adversarial
      ? { total: adversarial.total, detected: adversarial.detected, falsePositives: adversarial.falsePositives }
      : null,
    counts: {
      campaigns: db.campaigns.length,
      contacts: db.contacts.length,
      calls: db.calls.length,
      findings: db.findings.length,
      reports: db.reports.length,
    },
    db: dbPath(),
  });
}
