import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { auditDeterministic } from "../core/audit";
import { generateCall } from "../core/corpus/generator";
import { loadPolicyPack } from "../core/policy/loader";
import {
  checkBackpressure,
  checkBreakerOrder,
  checkDeterminism,
  checkLatency,
  checkStreamBatchEquivalence,
} from "../core/invariants/suite";
import { invariantName } from "../core/invariants/registry";
import type { BenchmarkReport, InvariantId, InvariantResult } from "../core/types";
import { arg, intArg } from "./args";

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))));
  return sorted[index];
}

function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function invariant(
  id: InvariantId,
  ok: boolean,
  detail: string,
): InvariantResult {
  return { id, name: invariantName(id), ok, detail, checkedAt: new Date().toISOString() };
}

async function main(): Promise<void> {
  const count = intArg("count", 100_000);
  const seed = intArg("seed", 42);
  const budgetMs = intArg("budget-ms", 100);
  const out = arg("out", path.join("benchmarks", "latest.json"))!;
  const policy = loadPolicyPack(arg("policy", "collections-in")!);

  const started = performance.now();
  const durations: number[] = new Array(count);
  const findingIds = new Set<string>();
  const invariantFailureCounts: Record<string, number> = {};
  let findingsTotal = 0;
  let critical = 0;
  let high = 0;
  let medium = 0;
  let ungrounded = 0;
  let duplicateFindingIds = 0;
  let totalTurns = 0;
  let callsWithFindings = 0;

  for (let index = 0; index < count; index += 1) {
    const call = generateCall(index, seed);
    totalTurns += call.turns.length;
    const start = performance.now();
    const audit = auditDeterministic(call, policy);
    durations[index] = performance.now() - start;

    findingsTotal += audit.findings.length;
    if (audit.findings.length > 0) callsWithFindings += 1;
    ungrounded += audit.droppedUngrounded;
    for (const finding of audit.findings) {
      if (finding.severity === "critical") critical += 1;
      if (finding.severity === "high") high += 1;
      if (finding.severity === "medium") medium += 1;
      if (findingIds.has(finding.id)) duplicateFindingIds += 1;
      else findingIds.add(finding.id);
    }
    for (const result of audit.invariants) {
      if (!result.ok) {
        invariantFailureCounts[result.id] = (invariantFailureCounts[result.id] ?? 0) + 1;
      }
    }
  }

  const wallMs = performance.now() - started;
  const sorted = [...durations].sort((a, b) => a - b);
  const totalAuditMs = durations.reduce((sum, value) => sum + value, 0);
  const p99 = percentile(sorted, 0.99);

  const determinism = checkDeterminism(policy, 100);
  const breaker = checkBreakerOrder(policy);
  const streamBatch = checkStreamBatchEquivalence(policy, 24);
  const backpressure = await checkBackpressure();
  const latency = checkLatency(p99, budgetMs);

  const runtimeFailures = (id: string): number => invariantFailureCounts[id] ?? 0;
  const runtime: InvariantResult[] = [
    invariant("I1_COMPLETE", count > 0, `${count}/${count} generated completed calls produced an audit.`),
    invariant(
      "I2_GROUNDED",
      ungrounded === 0 && runtimeFailures("I2_GROUNDED") === 0,
      `${ungrounded} ungrounded candidate(s) dropped; ${runtimeFailures("I2_GROUNDED")} runtime grounding failure(s).`,
    ),
    invariant(
      "I3_DETERMINISTIC",
      determinism.ok && runtimeFailures("I3_DETERMINISTIC") === 0,
      determinism.detail,
    ),
    invariant(
      "I4_FAIL_CLOSED",
      runtimeFailures("I4_FAIL_CLOSED") === 0,
      "Deterministic benchmark runs without a judge; every call is audited by the floor.",
    ),
    invariant(
      "I6_EVIDENCE_INTEGRITY",
      runtimeFailures("I6_EVIDENCE_INTEGRITY") === 0,
      `${runtimeFailures("I6_EVIDENCE_INTEGRITY")} findings-hash mismatch(es) in the benchmark run.`,
    ),
    invariant(
      "I7_PII_CONTAINMENT",
      runtimeFailures("I7_PII_CONTAINMENT") === 0,
      `${runtimeFailures("I7_PII_CONTAINMENT")} raw-PII finding(s) detected.`,
    ),
  ];

  const invariants = [...runtime, breaker, streamBatch, backpressure, latency];
  const invariantFailures = invariants.filter((entry) => !entry.ok).length;

  const report: BenchmarkReport = {
    generatedAt: new Date().toISOString(),
    environment: {
      node: process.version,
      platform: `${process.platform}/${process.arch}`,
      cpus: os.cpus().length,
      memoryMb: Math.round(os.totalmem() / 1024 / 1024),
      policyId: policy.id,
      policyVersion: policy.version,
    },
    workload: {
      calls: count,
      turnsPerCall: round(totalTurns / Math.max(1, count), 2),
      totalTurns,
      seed,
      adversarialShare: round(callsWithFindings / Math.max(1, count), 3),
    },
    throughput: {
      totalMs: round(wallMs),
      callsPerSecond: round(count / (totalAuditMs / 1000)),
      callsPerDayCapacity: Math.round((count / (totalAuditMs / 1000)) * 86_400),
      turnsPerSecond: round(totalTurns / (totalAuditMs / 1000)),
    },
    latencyMs: {
      min: round(sorted[0] ?? 0, 3),
      p50: round(percentile(sorted, 0.5), 3),
      p95: round(percentile(sorted, 0.95), 3),
      p99: round(p99, 3),
      p999: round(percentile(sorted, 0.999), 3),
      max: round(sorted[sorted.length - 1] ?? 0, 3),
      mean: round(totalAuditMs / Math.max(1, count), 3),
    },
    findings: {
      total: findingsTotal,
      perCall: round(findingsTotal / Math.max(1, count), 3),
      critical,
      high,
      medium,
    },
    integrity: {
      ungrounded,
      duplicateFindingIds,
      invariantFailures,
      determinismChecked: 100,
      determinismMismatches: determinism.ok ? 0 : 1,
    },
    invariants,
  };

  await fs.mkdir(path.dirname(out), { recursive: true });
  await fs.writeFile(out, JSON.stringify(report, null, 2), "utf8");

  console.log("Pramaan 2.0 — deterministic audit benchmark");
  console.log(`  workload       ${count.toLocaleString()} calls · ${totalTurns.toLocaleString()} turns (seed ${seed})`);
  console.log(`  audit time     ${(totalAuditMs / 1000).toFixed(2)}s · ${report.throughput.callsPerSecond.toLocaleString()} calls/s`);
  console.log(`  wall time      ${(wallMs / 1000).toFixed(2)}s · 100k/day capacity ${report.throughput.callsPerDayCapacity.toLocaleString()}/day`);
  console.log(`  latency        p50 ${report.latencyMs.p50}ms · p95 ${report.latencyMs.p95}ms · p99 ${report.latencyMs.p99}ms · p999 ${report.latencyMs.p999}ms`);
  console.log(`  findings       ${findingsTotal} total (${critical} critical, ${high} high, ${medium} medium)`);
  console.log(`  integrity      ungrounded=${ungrounded} duplicates=${duplicateFindingIds} invariantFailures=${invariantFailures}`);
  for (const entry of invariants) {
    console.log(`  ${entry.ok ? "PASS" : "FAIL"} ${entry.id.padEnd(24)} ${entry.detail}`);
  }
  console.log(`  wrote ${out}`);

  if (invariantFailures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
