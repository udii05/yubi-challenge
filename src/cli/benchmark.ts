import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { auditDeterministic } from "../core/audit";
import { generateCall } from "../core/corpus/generator";
import { compilePolicy } from "../core/policy/compiler";
import { loadPolicyPack } from "../core/policy/loader";
import { escapeRegex, normalizeForTerms } from "../core/text";
import {
  checkBackpressure,
  checkBreakerOrder,
  checkDeterminism,
  checkLatency,
  checkStreamBatchEquivalence,
} from "../core/invariants/suite";
import { invariantName } from "../core/invariants/registry";
import type {
  BenchmarkAblation,
  BenchmarkReport,
  BenchmarkStat,
  InvariantId,
  InvariantResult,
  PolicyPack,
} from "../core/types";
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

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
}

function stat(values: number[], digits = 3): BenchmarkStat {
  const avg = mean(values);
  const variance =
    values.length > 1
      ? values.reduce((sum, value) => sum + (value - avg) ** 2, 0) / (values.length - 1)
      : 0;
  const stddev = Math.sqrt(variance);
  const margin = values.length > 1 ? (1.96 * stddev) / Math.sqrt(values.length) : 0;
  return {
    mean: round(avg, digits),
    stddev: round(stddev, digits),
    ci95Low: round(avg - margin, digits),
    ci95High: round(avg + margin, digits),
    values: values.map((value) => round(value, digits)),
  };
}

function invariant(id: InvariantId, ok: boolean, detail: string): InvariantResult {
  return { id, name: invariantName(id), ok, detail, checkedAt: new Date().toISOString() };
}

interface TrialResult {
  durations: number[];
  sorted: number[];
  totalAuditMs: number;
  wallMs: number;
  findingsTotal: number;
  critical: number;
  high: number;
  medium: number;
  ungrounded: number;
  duplicateFindingIds: number;
  totalTurns: number;
  callsWithFindings: number;
  invariantFailureCounts: Record<string, number>;
}

function runTrial(count: number, seed: number, policy: PolicyPack): TrialResult {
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

  return {
    durations,
    sorted: [...durations].sort((a, b) => a - b),
    totalAuditMs: durations.reduce((sum, value) => sum + value, 0),
    wallMs: performance.now() - started,
    findingsTotal,
    critical,
    high,
    medium,
    ungrounded,
    duplicateFindingIds,
    totalTurns,
    callsWithFindings,
    invariantFailureCounts,
  };
}

function runAblation(count: number, seed: number, policy: PolicyPack): BenchmarkAblation {
  const sampleCalls = Math.min(count, 5_000);
  const turns: string[] = [];
  for (let index = 0; index < sampleCalls; index += 1) {
    const call = generateCall(index, seed);
    for (const turn of call.turns) {
      if (turn.role === "agent") turns.push(turn.text);
    }
  }

  const compiled = compilePolicy(policy);
  const groups = compiled.postCall.flatMap((rule) =>
    [...rule.termMatchers.entries()]
      .filter(([key]) => key !== "negationTerms")
      .map(([key, matcher]) => ({ key, matcher })),
  );

  let compiledHits = 0;
  const compiledStart = performance.now();
  for (const text of turns) {
    for (const group of groups) {
      compiledHits += group.matcher.find(text).length;
    }
  }
  const compiledMs = performance.now() - compiledStart;

  // Naive baseline: one word-boundary regex per literal term. Regexes are
  // precompiled once, and normalisation is done once per turn, so the
  // comparison is conservative in the baseline's favour.
  const naivePatterns = groups.map((group) =>
    group.matcher.terms.map(
      (term) =>
        new RegExp(
          `(?<![\\p{L}\\p{N}])${escapeRegex(term)}(?![\\p{L}\\p{N}])`,
          "iu",
        ),
    ),
  );
  let naiveHits = 0;
  const naiveStart = performance.now();
  for (const text of turns) {
    const normalized = normalizeForTerms(text);
    for (const patterns of naivePatterns) {
      for (const pattern of patterns) {
        if (pattern.test(normalized)) naiveHits += 1;
      }
    }
  }
  const naiveMs = performance.now() - naiveStart;

  return {
    calls: sampleCalls,
    turns: turns.length,
    compiledMs: round(compiledMs),
    naiveMs: round(naiveMs),
    speedup: round(naiveMs / Math.max(0.001, compiledMs), 2),
    compiledHits,
    naiveHits,
    note: "Same agent-turn sample; naive = one word-boundary regex per term, compiled = one alternation per group. Naive normalises once per turn, so the speedup is conservative.",
  };
}

async function main(): Promise<void> {
  const count = intArg("count", 100_000);
  const seed = intArg("seed", 42);
  const runs = Math.max(1, Math.min(10, intArg("runs", 3)));
  const budgetMs = intArg("budget-ms", 100);
  const out = arg("out", path.join("benchmarks", "latest.json"))!;
  const policy = loadPolicyPack(arg("policy", "collections-in")!);

  const trials: TrialResult[] = [];
  for (let run = 0; run < runs; run += 1) {
    const trial = runTrial(count, seed + run, policy);
    trials.push(trial);
    console.log(
      `  trial ${run + 1}/${runs}  ${(trial.totalAuditMs / 1000).toFixed(2)}s · ${round(
        count / (trial.totalAuditMs / 1000),
      ).toLocaleString()} calls/s · p99 ${round(percentile(trial.sorted, 0.99))}ms`,
    );
  }

  const primary = trials[0];
  const perRunCps = trials.map((trial) => count / (trial.totalAuditMs / 1000));
  const perRunP99 = trials.map((trial) => percentile(trial.sorted, 0.99));
  const perRunAuditMs = trials.map((trial) => trial.totalAuditMs);
  const throughputStat = stat(perRunCps, 2);
  const p99Stat = stat(perRunP99, 3);
  const auditStat = stat(perRunAuditMs, 2);
  const totalAuditMs = mean(perRunAuditMs);
  const wallMs = mean(trials.map((trial) => trial.wallMs));
  const ablation = runAblation(count, seed, policy);

  const determinism = checkDeterminism(policy, 100);
  const breaker = checkBreakerOrder(policy);
  const streamBatch = checkStreamBatchEquivalence(policy, 24);
  const backpressure = await checkBackpressure();
  const latency = checkLatency(p99Stat.mean, budgetMs);

  const aggregateFailures = (id: string): number =>
    trials.reduce((sum, trial) => sum + (trial.invariantFailureCounts[id] ?? 0), 0);
  const ungrounded = trials.reduce((sum, trial) => sum + trial.ungrounded, 0);
  const duplicateFindingIds = trials.reduce((sum, trial) => sum + trial.duplicateFindingIds, 0);

  const runtime: InvariantResult[] = [
    invariant(
      "I1_COMPLETE",
      count > 0,
      `${count}/${count} completed calls per trial across ${runs} trial(s) produced an audit.`,
    ),
    invariant(
      "I2_GROUNDED",
      ungrounded === 0 && aggregateFailures("I2_GROUNDED") === 0,
      `${ungrounded} ungrounded candidate(s) dropped across ${runs} trial(s); ${aggregateFailures(
        "I2_GROUNDED",
      )} runtime grounding failure(s).`,
    ),
    invariant(
      "I3_DETERMINISTIC",
      determinism.ok && aggregateFailures("I3_DETERMINISTIC") === 0,
      determinism.detail,
    ),
    invariant(
      "I4_FAIL_CLOSED",
      aggregateFailures("I4_FAIL_CLOSED") === 0,
      "Deterministic benchmark runs without a judge; every call is audited by the floor.",
    ),
    invariant(
      "I6_EVIDENCE_INTEGRITY",
      aggregateFailures("I6_EVIDENCE_INTEGRITY") === 0,
      `${aggregateFailures("I6_EVIDENCE_INTEGRITY")} findings-hash mismatch(es) across ${runs} trial(s).`,
    ),
    invariant(
      "I7_PII_CONTAINMENT",
      aggregateFailures("I7_PII_CONTAINMENT") === 0,
      `${aggregateFailures("I7_PII_CONTAINMENT")} raw-PII finding(s) detected.`,
    ),
  ];

  const invariants = [...runtime, breaker, streamBatch, backpressure, latency];
  const invariantFailures = invariants.filter((entry) => !entry.ok).length;

  const p50Values = trials.map((trial) => percentile(trial.sorted, 0.5));
  const p95Values = trials.map((trial) => percentile(trial.sorted, 0.95));
  const p999Values = trials.map((trial) => percentile(trial.sorted, 0.999));
  const minValues = trials.map((trial) => trial.sorted[0] ?? 0);
  const maxValues = trials.map((trial) => trial.sorted[trial.sorted.length - 1] ?? 0);
  const meanValues = trials.map((trial) => trial.totalAuditMs / Math.max(1, count));

  const report: BenchmarkReport = {
    generatedAt: new Date().toISOString(),
    runs,
    statistics: {
      callsPerSecond: throughputStat,
      p99Ms: p99Stat,
      auditMs: auditStat,
      trials: trials.map((trial, index) => ({
        run: index + 1,
        seed: seed + index,
        auditMs: round(trial.totalAuditMs, 2),
        callsPerSecond: round(perRunCps[index], 2),
        p99Ms: round(perRunP99[index], 3),
      })),
    },
    ablation,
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
      turnsPerCall: round(primary.totalTurns / Math.max(1, count), 2),
      totalTurns: primary.totalTurns,
      seed,
      adversarialShare: round(primary.callsWithFindings / Math.max(1, count), 3),
    },
    throughput: {
      totalMs: round(wallMs),
      callsPerSecond: throughputStat.mean,
      callsPerDayCapacity: Math.round(throughputStat.mean * 86_400),
      turnsPerSecond: round(
        primary.totalTurns / (primary.totalAuditMs / 1000),
      ),
    },
    latencyMs: {
      min: round(mean(minValues), 3),
      p50: round(mean(p50Values), 3),
      p95: round(mean(p95Values), 3),
      p99: p99Stat.mean,
      p999: round(mean(p999Values), 3),
      max: round(mean(maxValues), 3),
      mean: round(mean(meanValues), 3),
    },
    findings: {
      total: primary.findingsTotal,
      perCall: round(primary.findingsTotal / Math.max(1, count), 3),
      critical: primary.critical,
      high: primary.high,
      medium: primary.medium,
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
  console.log(
    `  workload       ${count.toLocaleString()} calls · ${primary.totalTurns.toLocaleString()} turns (seed ${seed}) · ${runs} trial(s)`,
  );
  console.log(
    `  aggregate      ${throughputStat.mean.toLocaleString()} calls/s (95% CI ${throughputStat.ci95Low.toLocaleString()}–${throughputStat.ci95High.toLocaleString()})`,
  );
  console.log(
    `  latency        p99 ${p99Stat.mean}ms (95% CI ${p99Stat.ci95Low}–${p99Stat.ci95High}) · p99 σ ${p99Stat.stddev}ms`,
  );
  console.log(
    `  audit time     mean ${(auditStat.mean / 1000).toFixed(2)}s · σ ${(auditStat.stddev / 1000).toFixed(2)}s`,
  );
  console.log(
    `  findings       ${primary.findingsTotal} total (${primary.critical} critical, ${primary.high} high, ${primary.medium} medium)`,
  );
  console.log(
    `  ablation       compiled ${ablation.compiledMs}ms vs naive ${ablation.naiveMs}ms (${ablation.speedup}×) on ${ablation.calls.toLocaleString()} calls / ${ablation.turns.toLocaleString()} agent turns`,
  );
  console.log(
    `  integrity      ungrounded=${ungrounded} duplicates=${duplicateFindingIds} invariantFailures=${invariantFailures}`,
  );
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
