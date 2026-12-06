export type Severity = "info" | "low" | "medium" | "high" | "critical";

export type FindingStatus = "open" | "upheld" | "dismissed" | "escalated";

export type RulePhase = "pre_call" | "in_call" | "post_call";

export type RuleKind = "deterministic" | "semantic";

export type Engine = "heuristic" | "llm" | "hybrid";

export type TurnRole = "agent" | "user" | "system";

export type CallStatus = "completed" | "no_answer" | "error";

export type Source = "bolna" | "vapi" | "retell" | "generic" | "batch" | "seed" | "simulated";

export interface Turn {
  index: number;
  role: TurnRole;
  text: string;
  startMs: number;
  endMs: number;
}

export interface CallEnvelope {
  id: string;
  provider: Source;
  providerExecutionId: string | null;
  campaignId: string | null;
  contactId: string | null;
  agentId: string | null;
  startedAt: string;
  durationMs: number;
  status: CallStatus;
  turns: Turn[];
  recordingUrl: string | null;
  metadata: Record<string, unknown>;
}

export interface Policy {
  id: string;
  name: string;
  version: string;
  owner: string;
  createdAt: string;
  jurisdiction?: string;
  disclaimer: string;
}

export interface PolicyRule {
  id: string;
  code: string;
  implementation: string;
  title: string;
  phase: RulePhase;
  kind: RuleKind;
  severity: Severity;
  clauseRef: string;
  citation: string;
  citationNote: string;
  description: string;
  config: Record<string, unknown>;
}

export interface PolicyPack extends Policy {
  rules: PolicyRule[];
}

export interface Contact {
  id: string;
  name: string;
  phoneMasked: string;
  phoneHash: string;
  timeZone: string;
  consentStatus: "granted" | "missing" | "expired" | "revoked";
  consentCapturedAt: string | null;
  dndStatus: "clean" | "listed" | "unknown";
  attempts: string[];
  blocked: boolean;
  blockReason?: string;
}

export interface Campaign {
  id: string;
  name: string;
  client: string;
  agentName: string;
  status: "active" | "paused" | "completed";
  script: string;
  policyId: string;
  contactIds: string[];
  pauseReason?: string;
  createdAt: string;
}

export interface CallRecord {
  id: string;
  bolnaExecutionId: string | null;
  providerExecutionId?: string | null;
  provider?: Source;
  campaignId: string;
  contactId: string | null;
  agentId: string | null;
  startedAt: string;
  durationMs: number;
  status: CallStatus;
  turns: Turn[];
  recordingUrl: string | null;
  transcriptHash: string;
  source: Source;
  costInr: number | null;
  auditedAt: string | null;
  engine: Engine | null;
  degraded: boolean;
  policyId?: string;
  policyVersion?: string;
}

export interface Finding {
  id: string;
  callId: string;
  ruleId: string;
  ruleCode: string;
  severity: Severity;
  quote: string;
  turnIndex: number;
  startMs: number;
  confidence: number;
  status: FindingStatus;
  engine: Engine;
  rationale: string;
  createdAt: string;
  reviewerNote?: string;
}

export interface GateCheck {
  ruleId: string;
  code: string;
  ok: boolean;
  message: string;
  detail?: string;
}

export interface GateResult {
  decision: "allow" | "deny" | "reschedule";
  checks: GateCheck[];
  evaluatedAt: string;
  nextWindow: string | null;
  policyId: string;
  policyVersion: string;
}

export interface RawFinding {
  ruleCode: string;
  severity: Severity;
  quote: string;
  turnIndex: number;
  confidence: number;
  rationale: string;
}

export interface ChainEntry {
  callId: string;
  transcriptHash: string;
  findingsHash: string;
  prevHash: string;
  hash: string;
}

export interface Report {
  id: string;
  campaignId: string;
  periodStart: string;
  periodEnd: string;
  generatedAt: string;
  callCount: number;
  findingCount: number;
  openCount: number;
  criticalCount: number;
  chain: ChainEntry[];
  reportHash: string;
  signedBy: string | null;
  signedAt: string | null;
  engine: string;
  policyVersion: string;
  invariantSummary?: InvariantSummary;
}

export interface AuditEvent {
  id: string;
  at: string;
  type: "gate" | "ingest" | "audit" | "breaker" | "review" | "report" | "invariant";
  message: string;
  callId?: string;
  campaignId?: string;
}

export interface Settings {
  judgeMode: Engine;
  semanticSampleRate?: number;
}

export interface DB {
  policy: Policy;
  rules: PolicyRule[];
  contacts: Contact[];
  campaigns: Campaign[];
  calls: CallRecord[];
  findings: Finding[];
  reports: Report[];
  events: AuditEvent[];
  settings: Settings;
}

export interface CalibrationLabel {
  callId: string;
  expected: string[];
  note: string;
}

export interface GateLabel {
  contactId: string;
  campaignId: string;
  expected: "allow" | "deny" | "reschedule";
}

export interface RuleScore {
  code: string;
  title: string;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  expected: number;
  precision: number | null;
  recall: number | null;
}

export interface CalibrationResult {
  perRule: RuleScore[];
  overall: {
    precision: number | null;
    recall: number | null;
    truePositives: number;
    falsePositives: number;
    falseNegatives: number;
  };
  gate: {
    correct: number;
    total: number;
    accuracy: number;
  };
}

/* -------------------------------- invariants ------------------------------- */

export type InvariantId =
  | "I1_COMPLETE"
  | "I2_GROUNDED"
  | "I3_DETERMINISTIC"
  | "I4_FAIL_CLOSED"
  | "I5_BREAKER_ORDER"
  | "I6_EVIDENCE_INTEGRITY"
  | "I7_PII_CONTAINMENT"
  | "I8_STREAM_BATCH_EQ"
  | "I9_NO_SILENT_DROP"
  | "I10_LATENCY_BUDGET";

export interface InvariantResult {
  id: InvariantId;
  name: string;
  ok: boolean;
  detail: string;
  checkedAt: string;
}

export interface InvariantSummary {
  total: number;
  passed: number;
  failed: number;
}

export interface AuditResult {
  findings: Finding[];
  engine: Engine;
  degraded: boolean;
  droppedUngrounded: number;
  findingsHash: string;
  invariants: InvariantResult[];
  evaluatedAt: string;
  policyId: string;
  policyVersion: string;
  engineConfigHash: string;
}

export interface CanonicalCall extends CallEnvelope {
  transcriptHash: string;
}

export interface BenchmarkStat {
  mean: number;
  stddev: number;
  ci95Low: number;
  ci95High: number;
  values: number[];
}

export interface BenchmarkTrial {
  run: number;
  seed: number;
  auditMs: number;
  callsPerSecond: number;
  p99Ms: number;
}

export interface BenchmarkAblation {
  calls: number;
  turns: number;
  compiledMs: number;
  naiveMs: number;
  speedup: number;
  compiledHits: number;
  naiveHits: number;
  note: string;
}

export interface BenchmarkReport {
  generatedAt: string;
  runs?: number;
  statistics?: {
    callsPerSecond: BenchmarkStat;
    p99Ms: BenchmarkStat;
    auditMs: BenchmarkStat;
    trials: BenchmarkTrial[];
  };
  ablation?: BenchmarkAblation;
  environment: {
    node: string;
    platform: string;
    cpus: number;
    memoryMb: number;
    policyId: string;
    policyVersion: string;
  };
  workload: {
    calls: number;
    turnsPerCall: number;
    totalTurns: number;
    seed: number;
    adversarialShare: number;
  };
  throughput: {
    totalMs: number;
    callsPerSecond: number;
    callsPerDayCapacity: number;
    turnsPerSecond: number;
  };
  latencyMs: {
    min: number;
    p50: number;
    p95: number;
    p99: number;
    p999: number;
    max: number;
    mean: number;
  };
  findings: {
    total: number;
    perCall: number;
    critical: number;
    high: number;
    medium: number;
  };
  integrity: {
    ungrounded: number;
    duplicateFindingIds: number;
    invariantFailures: number;
    determinismChecked: number;
    determinismMismatches: number;
  };
  invariants: InvariantResult[];
}

export interface AdversarialCaseResult {
  id: string;
  family: string;
  description: string;
  expected: string | null;
  detected: boolean;
  ruleCodes: string[];
  knownLimitation: boolean;
}

export interface AdversarialReport {
  generatedAt: string;
  total: number;
  detected: number;
  missed: number;
  falsePositives: number;
  byFamily: {
    family: string;
    total: number;
    detected: number;
    rate: number;
  }[];
  cases: AdversarialCaseResult[];
}
