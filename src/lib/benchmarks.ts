import { readFileSync } from "node:fs";
import path from "node:path";
import type { AdversarialReport, BenchmarkReport } from "@/core/types";

export function readBenchmark(): BenchmarkReport | null {
  try {
    return JSON.parse(
      readFileSync(path.join(process.cwd(), "benchmarks", "latest.json"), "utf8"),
    ) as BenchmarkReport;
  } catch {
    return null;
  }
}

export function readAdversarial(): AdversarialReport | null {
  try {
    return JSON.parse(
      readFileSync(path.join(process.cwd(), "benchmarks", "adversarial.json"), "utf8"),
    ) as AdversarialReport;
  } catch {
    return null;
  }
}

export function benchmarkPath(): string {
  return path.join(process.cwd(), "benchmarks", "latest.json");
}
