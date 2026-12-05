import { performance } from "node:perf_hooks";
import { auditDeterministic } from "../core/audit";
import { generateCall } from "../core/corpus/generator";
import { runAdversarialSuite } from "../core/corpus/adversarial";
import { buildReport, signReport, verifyReport } from "../core/evidence/report";
import { loadPolicyPack } from "../core/policy/loader";
import type { CallRecord, Finding } from "../core/types";
import { arg, intArg } from "./args";

async function main(): Promise<void> {
  const policy = loadPolicyPack(arg("policy", "collections-in")!);
  const callsToAudit = intArg("calls", 10_000);
  const now = new Date();

  console.log("Pramaan 2.0 — invariant verification for autonomous voice agents");
  console.log(`policy ${policy.id} v${policy.version} · ${policy.rules.length} controls\n`);

  const calls: CallRecord[] = [];
  const findings: Finding[] = [];
  let ungrounded = 0;
  let invariantFailures = 0;

  const started = performance.now();
  for (let index = 0; index < callsToAudit; index += 1) {
    const call = generateCall(index, 2026);
    const audit = auditDeterministic(call, policy);
    const audited: CallRecord = {
      ...call,
      auditedAt: now.toISOString(),
      engine: audit.engine,
      degraded: audit.degraded,
      policyId: audit.policyId,
      policyVersion: audit.policyVersion,
    };
    calls.push(audited);
    findings.push(...audit.findings);
    ungrounded += audit.droppedUngrounded;
    invariantFailures += audit.invariants.filter((entry) => !entry.ok).length;
  }
  const elapsed = performance.now() - started;

  console.log("1. Batch audit");
  console.log(`   ${callsToAudit.toLocaleString()} calls · ${(elapsed / 1000).toFixed(2)}s · ${Math.round(callsToAudit / (elapsed / 1000)).toLocaleString()} calls/s`);
  console.log(`   ${findings.length} findings · ${ungrounded} ungrounded dropped · ${invariantFailures} runtime invariant failures\n`);

  const adversarial = runAdversarialSuite(policy);
  console.log("2. Adversarial suite (deterministic tier)");
  console.log(`   ${adversarial.detected}/${adversarial.total} cases behaved as expected · ${adversarial.falsePositives} false positive(s)`);
  const knownMisses = adversarial.cases.filter((entry) => !entry.detected && entry.knownLimitation);
  if (knownMisses.length > 0) {
    console.log(`   ${knownMisses.length} documented limitation(s): ${knownMisses.map((entry) => entry.id).join(", ")}\n`);
  } else {
    console.log("");
  }

  const campaign = {
    id: "sim-campaign",
    name: "Yubi P4 — 100k/day simulation",
    client: "Reference lender",
    agentName: "Aarav",
    status: "active" as const,
    script: "Namaste, main ek AI assistant hoon.",
    policyId: policy.id,
    contactIds: [],
    createdAt: "2026-12-01T00:00:00.000Z",
  };
  const report = buildReport({ campaign, calls, findings, policy, now });
  const signed = signReport(report, "Demo Compliance Officer", now);
  const verification = verifyReport(signed, calls, findings);

  console.log("3. Evidence chain");
  console.log(`   report ${signed.id} · ${signed.callCount} calls · ${signed.findingCount} findings`);
  console.log(`   chain verified=${verification.ok} · report hash ${signed.reportHash.slice(0, 20)}…\n`);

  const byRule = new Map<string, number>();
  for (const finding of findings) byRule.set(finding.ruleCode, (byRule.get(finding.ruleCode) ?? 0) + 1);
  console.log("Findings by control");
  for (const rule of policy.rules) {
    const count = byRule.get(rule.code) ?? 0;
    if (count > 0) console.log(`  ${rule.code.padEnd(32)} ${count}`);
  }

  console.log("\nInvariant posture");
  const sample = auditDeterministic(generateCall(0, 2026), policy);
  for (const entry of sample.invariants) {
    console.log(`  ${entry.ok ? "PASS" : "FAIL"} ${entry.id.padEnd(24)} ${entry.detail}`);
  }
  console.log("\nRun `npm run bench -- --count 100000` for the full scale proof.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
