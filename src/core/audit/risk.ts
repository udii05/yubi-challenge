import type { AuditResult, CallRecord, Severity } from "../types";

const SEVERITY_SCORE: Record<Severity, number> = {
  critical: 1,
  high: 0.7,
  medium: 0.4,
  low: 0.15,
  info: 0.05,
};

/**
 * A transparent risk score used to allocate the semantic-review budget. It is
 * deliberately explainable: finding severity, call length, and the uncertainty
 * of a clean call. No black-box model is allowed to decide what gets audited.
 */
export function riskScore(call: CallRecord, audit: AuditResult): number {
  const findingScore = audit.findings.reduce(
    (max, finding) => Math.max(max, SEVERITY_SCORE[finding.severity] ?? 0),
    0,
  );
  const density = Math.min(0.25, audit.findings.length / 20);
  const length = Math.min(0.2, call.turns.length / 200);
  const cleanUncertainty = audit.findings.length === 0 ? 0.15 : 0;
  return Math.min(1, Math.round((findingScore + density + length + cleanUncertainty) * 1000) / 1000);
}

export function riskBand(score: number): "critical" | "high" | "medium" | "low" {
  if (score >= 0.9) return "critical";
  if (score >= 0.65) return "high";
  if (score >= 0.35) return "medium";
  return "low";
}

export interface RiskSelection<T> {
  item: T;
  score: number;
}

/**
 * Select calls for the semantic tier. Every call already gets the deterministic
 * floor; this is only the budgeted second tier. Selection is deterministic for
 * a given input order, which makes the cost model and the benchmark repeatable.
 */
export function selectForSemanticReview<T>(
  items: T[],
  scoreOf: (item: T) => number,
  sampleRate: number,
): RiskSelection<T>[] {
  if (items.length === 0) return [];
  const target = Math.max(1, Math.ceil(items.length * Math.min(1, Math.max(0, sampleRate))));
  return items
    .map((item) => ({ item, score: scoreOf(item) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, target);
}
