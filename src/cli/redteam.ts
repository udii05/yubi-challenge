import { promises as fs } from "node:fs";
import path from "node:path";
import { runAdversarialSuite } from "../core/corpus/adversarial";
import { loadPolicyPack } from "../core/policy/loader";
import { arg } from "./args";

async function main(): Promise<void> {
  const policy = loadPolicyPack(arg("policy", "collections-in")!);
  const out = arg("out", path.join("benchmarks", "adversarial.json"))!;
  const report = runAdversarialSuite(policy);

  await fs.mkdir(path.dirname(out), { recursive: true });
  await fs.writeFile(out, JSON.stringify(report, null, 2), "utf8");

  console.log("Pramaan 2.0 — adversarial red-team suite (deterministic tier)");
  console.log(`  ${report.detected}/${report.total} cases behaved as expected · ${report.falsePositives} false positive(s)`);
  for (const row of report.byFamily) {
    console.log(`  ${row.family.padEnd(18)} ${row.detected}/${row.total} (${Math.round(row.rate * 100)}%)`);
  }
  const missed = report.cases.filter((entry) => !entry.detected);
  if (missed.length > 0) {
    console.log("  cases needing attention:");
    for (const entry of missed) {
      console.log(`    - ${entry.id} [${entry.family}] expected=${entry.expected ?? "none"} got=${entry.ruleCodes.join(",") || "none"} knownLimitation=${entry.knownLimitation}`);
    }
  }
  console.log(`  wrote ${out}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
