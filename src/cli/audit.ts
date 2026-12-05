import { createWriteStream, promises as fs } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { auditCall, auditDeterministic } from "../core/audit";
import { loadPolicyPack } from "../core/policy/loader";
import { toCallRecord } from "../core/ingest";
import type { Finding } from "../core/types";
import { streamJsonl } from "../adapters/jsonl";
import { arg, flag, intArg } from "./args";

async function main(): Promise<void> {
  const input = arg("input", path.join("data", "sample", "calls.jsonl"))!;
  const out = arg("out", path.join("data", "audit", "findings.jsonl"))!;
  const summaryPath = arg("summary", path.join("data", "audit", "summary.json"))!;
  const policy = loadPolicyPack(arg("policy", "collections-in")!);
  const useLlm = flag("llm");
  const limit = intArg("limit", Number.MAX_SAFE_INTEGER);

  await fs.mkdir(path.dirname(out), { recursive: true });
  await fs.mkdir(path.dirname(summaryPath), { recursive: true });
  const findingsStream = createWriteStream(out, { encoding: "utf8" });

  const started = performance.now();
  let calls = 0;
  let findings = 0;
  let ungrounded = 0;
  let invariantFailures = 0;
  const byRule: Record<string, number> = {};
  const bySeverity: Record<string, number> = {};
  const failureDetails: string[] = [];

  for await (const raw of streamJsonl(input)) {
    if (calls >= limit) break;
    const call = toCallRecord(raw);
    const audit = useLlm
      ? await auditCall(call, policy, new Date(), "llm")
      : auditDeterministic(call, policy);
    calls += 1;
    findings += audit.findings.length;
    ungrounded += audit.droppedUngrounded;
    for (const finding of audit.findings as Finding[]) {
      byRule[finding.ruleCode] = (byRule[finding.ruleCode] ?? 0) + 1;
      bySeverity[finding.severity] = (bySeverity[finding.severity] ?? 0) + 1;
      findingsStream.write(`${JSON.stringify(finding)}\n`);
    }
    for (const invariant of audit.invariants) {
      if (!invariant.ok) {
        invariantFailures += 1;
        if (failureDetails.length < 20) failureDetails.push(`${invariant.id}: ${invariant.detail}`);
      }
    }
  }

  await new Promise<void>((resolve, reject) => {
    findingsStream.end(() => resolve());
    findingsStream.on("error", reject);
  });

  const elapsed = performance.now() - started;
  const summary = {
    generatedAt: new Date().toISOString(),
    policy: { id: policy.id, version: policy.version },
    engine: useLlm ? "hybrid-or-degraded" : "heuristic",
    calls,
    findings,
    ungrounded,
    invariantFailures,
    failureDetails,
    byRule,
    bySeverity,
    elapsedMs: Math.round(elapsed),
    callsPerSecond: Math.round((calls / (elapsed / 1000)) * 100) / 100,
  };
  await fs.writeFile(summaryPath, JSON.stringify(summary, null, 2), "utf8");

  console.log(`audited ${calls} calls in ${(elapsed / 1000).toFixed(2)}s (${summary.callsPerSecond} calls/s)`);
  console.log(`findings=${findings} ungrounded=${ungrounded} invariantFailures=${invariantFailures}`);
  console.log(`byRule=${JSON.stringify(byRule)}`);
  console.log(`wrote ${out} and ${summaryPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
