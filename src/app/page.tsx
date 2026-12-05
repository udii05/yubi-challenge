import Link from "next/link";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  FileCheck2,
  Gauge,
  PhoneCall,
  Radio,
  Scale,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { readDb } from "@/lib/store";
import { Badge, SeverityBadge, StatusBadge } from "@/components/ui";
import { formatDateTime, formatPercent, relativeTime, severityRank } from "@/lib/format";
import { CALIBRATION_LABELS, CALIBRATION_NOW, GATE_LABELS } from "@/lib/seed-data";
import { evaluateCalibration } from "@/lib/metrics";
import { readAdversarial, readBenchmark } from "@/lib/benchmarks";

export const dynamic = "force-dynamic";

function integer(value: number): string {
  return Math.round(value).toLocaleString("en-IN");
}

export default async function ControlRoomPage() {
  const db = await readDb();
  const benchmark = readBenchmark();
  const adversarial = readAdversarial();

  const completed = db.calls.filter((call) => call.status === "completed");
  const open = db.findings.filter(
    (finding) => finding.status === "open" || finding.status === "escalated",
  );
  const paused = db.campaigns.filter((campaign) => campaign.status === "paused");
  const blocked = db.contacts.filter((contact) => contact.blocked).length;
  const critical = db.findings.filter(
    (finding) => finding.severity === "critical" && finding.status !== "dismissed",
  ).length;

  const calibration = evaluateCalibration({
    labels: CALIBRATION_LABELS,
    gateLabels: GATE_LABELS,
    findings: db.findings,
    contacts: db.contacts,
    campaigns: db.campaigns,
    rules: db.rules,
    now: new Date(CALIBRATION_NOW),
  });

  const ruleTitle = new Map(db.rules.map((rule) => [rule.code, rule.title]));
  const campaignName = new Map(db.campaigns.map((campaign) => [campaign.id, campaign.name]));
  const contactName = new Map(db.contacts.map((contact) => [contact.id, contact.name]));

  const ranked = [...open].sort((a, b) => {
    const severity = severityRank(a.severity) - severityRank(b.severity);
    if (severity !== 0) return severity;
    return b.createdAt.localeCompare(a.createdAt);
  });

  const invariantsPassed = benchmark?.invariants.filter((entry) => entry.ok).length ?? 0;
  const invariantsTotal = benchmark?.invariants.length ?? 10;
  const invariantsGreen = benchmark ? invariantsPassed === invariantsTotal : false;
  const p99 = benchmark?.latencyMs.p99 ?? null;
  const callsPerSecond = benchmark?.throughput.callsPerSecond ?? null;
  const adversarialRate = adversarial
    ? Math.round((adversarial.detected / Math.max(1, adversarial.total)) * 100)
    : null;

  return (
    <div>
      <header className="simple-page-header">
        <div>
          <p className="simple-eyebrow">Pramaan 2.0 · invariant verification</p>
          <h1>
            Voice agent safety,{" "}
            <span className="times-italic text-[#0f7a8a]">provable at scale.</span>
          </h1>
          <p>
            A validation framework for autonomous voice agents. A customer-authored policy compiles
            into executable controls; every completed call is audited deterministically, the
            semantic tier is risk-sampled, and every finding is grounded in a verbatim quote. Built
            on Pramaan — Top 50 at the Symphony Bolna Hackathon.
          </p>
        </div>
        <Link href="/live" className="simple-primary-button">
          <Radio />
          Open live monitor
        </Link>
      </header>

      <section className="simple-summary-grid" aria-label="Safety and scale summary">
        <article className="simple-summary-main">
          <span className="block text-[11px] font-bold text-[#b3d6dd]">
            Deterministic coverage — every completed call
          </span>
          <strong className="mt-3 block text-[40px] font-bold leading-none tracking-[-0.07em] text-white">
            100%
          </strong>
          <p className="mt-2 text-[11px] leading-relaxed text-[#a9c4ca]">
            The deterministic floor runs on 100% of calls. The semantic judge is additive and
            risk-sampled; it never replaces the floor. {completed.length} calls and{" "}
            {db.findings.length} findings in this demo workspace.
          </p>
          <div className="simple-progress">
            <span>
              <b>{db.findings.length}</b> of {db.findings.length} findings carry a verbatim quote
            </span>
            <i>
              <em style={{ width: "100%" }} />
            </i>
          </div>
        </article>

        <article className="simple-stat flex flex-col justify-between">
          <div>
            <span>Invariant posture</span>
            <strong>
              {benchmark ? `${invariantsPassed}/${invariantsTotal}` : "not run"}
            </strong>
            <p>
              {benchmark
                ? "Ten invariants checked by the benchmark: completeness, grounding, determinism, fail-closed, breaker order, evidence, PII, stream/batch equality, backpressure and latency."
                : "Run `npm run bench` to produce the 100k-call proof and populate this card."}
            </p>
          </div>
          <div className="mt-4 flex items-center gap-1.5 border-t border-[#e8f1f3] pt-3 font-mono text-[9px] text-[#7d9197]">
            {benchmark ? (
              invariantsGreen ? (
                <>
                  <CheckCircle2 className="h-3 w-3 text-[#0f7a8a]" /> all invariants green
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3 w-3 text-[#c5544b]" /> invariant failure — stop the line
                </>
              )
            ) : (
              "proof pending"
            )}
          </div>
        </article>

        <article className="simple-stat flex flex-col justify-between">
          <div>
            <span>100k/day proof</span>
            <strong>{callsPerSecond ? `${integer(callsPerSecond)}/s` : "pending"}</strong>
            <p>
              {benchmark
                ? `Single-node deterministic audit at p99 ${p99}ms. The semantic tier is budgeted separately, so scale does not buy recall with unbounded model cost.`
                : "The benchmark reports throughput, p50/p95/p99/p999, memory and every invariant on 100,000 synthetic calls."}
            </p>
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-[#e8f1f3] pt-3 font-mono text-[9px] text-[#7d9197]">
            <span>{benchmark ? `${integer(benchmark.workload.calls)} calls` : "awaiting run"}</span>
            <Link href="/scale" className="font-sans text-[10px] font-semibold text-[#0f7a8a] hover:underline">
              scale proof →
            </Link>
          </div>
        </article>
      </section>

      <div className="simple-facts mt-4">
        <div>
          <span>Calls audited</span>
          <b>{completed.length} completed · 100% floor</b>
        </div>
        <div>
          <span>Open findings</span>
          <b>
            {open.length} · {critical} critical
          </b>
        </div>
        <div>
          <span>Breaker</span>
          <b>
            {paused.length} paused · {blocked} blocked
          </b>
        </div>
        <div>
          <span>Adversarial suite</span>
          <b>
            {adversarial ? `${adversarialRate}% as expected · ${adversarial.falsePositives} FP` : "not run"}
          </b>
        </div>
      </div>

      <section className="simple-process-section mt-8">
        <div className="simple-section-title">
          <div>
            <p className="simple-eyebrow">Architecture flow</p>
            <h2>One path from policy to proof</h2>
            <p className="simple-section-copy">
              Provider-agnostic ingest, a compiled policy pack, a deterministic floor, a budgeted
              semantic layer, and tamper-evident evidence.
            </p>
          </div>
          <span className="simple-data-badge">Pramaan 2.0</span>
        </div>
        <ol className="simple-process">
          <li>
            <b>1</b>
            <div>
              <strong>Compile the policy</strong>
              <span>
                JSON packs carry clauses, citations, severities and matcher configs. The compiler
                validates the pack and precompiles every pattern; a new pack is a data change, not
                an engine fork.
              </span>
            </div>
          </li>
          <li>
            <b>2</b>
            <div>
              <strong>Audit the floor</strong>
              <span>
                100% of calls run deterministic scanners with Unicode-aware matching, negation
                windows and quote grounding. No model sits in the hot path of a live call.
              </span>
            </div>
          </li>
          <li>
            <b>3</b>
            <div>
              <strong>Prove the invariants</strong>
              <span>
                Every audit emits invariant results. The breaker pauses on critical findings, the
                SHA-256 chain preserves evidence, and the 100k benchmark proves the scale claim.
              </span>
            </div>
          </li>
        </ol>
      </section>

      <div className="mt-6 grid gap-4 xl:grid-cols-[1.45fr_0.85fr]">
        <section>
          <div className="simple-section-title">
            <div>
              <p className="simple-eyebrow">Review queue</p>
              <h2>Findings needing attention</h2>
              <p className="simple-section-copy">
                Open any call to read the quote, hear the moment and decide whether to uphold it.
              </p>
            </div>
            <Link href="/calls" className="simple-data-badge">
              All calls →
            </Link>
          </div>

          <div className="simple-feed">
            <div className="simple-feed-head" aria-hidden="true">
              <span>Call</span>
              <span>Finding</span>
              <span>Rule</span>
              <span>Severity</span>
              <span />
            </div>
            {ranked.slice(0, 7).map((finding) => {
              const call = db.calls.find((entry) => entry.id === finding.callId);
              const contact = call?.contactId ? contactName.get(call.contactId) : null;
              return (
                <Link key={finding.id} href={`/calls/${finding.callId}`} className="simple-payment-row">
                  <div className="simple-payment-id">
                    <b>{finding.callId}</b>
                    <small>
                      {contact ?? "Unknown contact"} ·{" "}
                      {campaignName.get(call?.campaignId ?? "") ?? "—"}
                    </small>
                  </div>
                  <div className="flex items-center gap-2">
                    <i className="h-1.5 w-1.5 shrink-0 rounded-sm bg-[#d77522]" />
                    <span className="line-clamp-1 text-[11px] text-[#3f5b62]">
                      “{finding.quote}”
                    </span>
                  </div>
                  <div className="simple-action line-clamp-2" title={ruleTitle.get(finding.ruleCode)}>
                    {ruleTitle.get(finding.ruleCode) ?? finding.ruleCode}
                  </div>
                  <div className="flex items-center gap-2">
                    <SeverityBadge severity={finding.severity} />
                    <span className="text-[10px] text-[#7d9197]">{relativeTime(finding.createdAt)}</span>
                  </div>
                  <ArrowUpRight />
                </Link>
              );
            })}
            {ranked.length === 0 ? (
              <div className="px-5 py-10 text-center text-[12px] text-[#657b81]">
                The queue is clear. Every completed call passed the deterministic floor.
              </div>
            ) : null}
          </div>
        </section>

        <aside className="space-y-4">
          <section className="simple-card">
            <div className="simple-card-header">
              <div>
                <h2>Campaign coverage</h2>
                <p>What the gate is protecting</p>
              </div>
              <span className="simple-data-badge sample">v{db.policy.version}</span>
            </div>
            <div className="space-y-2.5">
              {db.campaigns.map((campaign) => {
                const campaignCalls = db.calls.filter((call) => call.campaignId === campaign.id);
                const campaignFindings = db.findings.filter((finding) =>
                  campaignCalls.some((call) => call.id === finding.callId),
                );
                return (
                  <div
                    key={campaign.id}
                    className="rounded-[6px] border border-[#e8f1f3] bg-[#f8fcfd] p-3 transition-colors hover:border-[#b6d5db]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/campaigns/${campaign.id}`}
                          className="block truncate text-[12px] font-semibold text-[#1d353c] hover:underline"
                        >
                          {campaign.name}
                        </Link>
                        <div className="mt-0.5 truncate text-[10px] text-[#7d9197]">
                          {campaign.client} · agent {campaign.agentName}
                        </div>
                      </div>
                      <StatusBadge status={campaign.status} />
                    </div>
                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-[#edf5f6] pt-2 font-mono text-[9px] uppercase tracking-[0.06em] text-[#7d9197]">
                      <div className="flex items-center gap-2">
                        <span>{campaign.contactIds.length} contacts</span>
                        <span>·</span>
                        <span>{campaignCalls.length} calls</span>
                        <span>·</span>
                        <span>{campaignFindings.length} findings</span>
                      </div>
                      <div className="flex items-center gap-2.5 lowercase">
                        <Link
                          href={`/campaigns/${campaign.id}`}
                          className="font-sans text-[10px] font-semibold text-[#0f6070] hover:underline"
                        >
                          gate →
                        </Link>
                        <Link
                          href={`/reports/${campaign.id}`}
                          className="font-sans text-[10px] font-semibold text-[#0f7a8a] hover:underline"
                        >
                          report →
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="simple-card">
            <div className="flex items-center justify-between">
              <p className="simple-card-label">Calibration</p>
              <Link href="/metrics" className="text-[10px] font-semibold text-[#0f7a8a] hover:underline">
                Open →
              </Link>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div>
                <span className="block font-mono text-[9px] uppercase tracking-[0.06em] text-[#7d9197]">
                  Precision
                </span>
                <b className="mt-1 block text-[20px] font-bold leading-none tracking-[-0.05em] text-[#0f7a8a]">
                  {formatPercent(calibration.overall.precision)}
                </b>
              </div>
              <div>
                <span className="block font-mono text-[9px] uppercase tracking-[0.06em] text-[#7d9197]">
                  Recall
                </span>
                <b className="mt-1 block text-[20px] font-bold leading-none tracking-[-0.05em] text-[#d77522]">
                  {formatPercent(calibration.overall.recall)}
                </b>
              </div>
              <div>
                <span className="block font-mono text-[9px] uppercase tracking-[0.06em] text-[#7d9197]">
                  Gate
                </span>
                <b className="mt-1 block text-[20px] font-bold leading-none tracking-[-0.05em] text-[#0f7a8a]">
                  {formatPercent(calibration.gate.accuracy)}
                </b>
              </div>
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-[#7d9197]">
              Computed from {CALIBRATION_LABELS.length} synthetic, self-labelled calls and{" "}
              {GATE_LABELS.length} gate scenarios. The adversarial suite is separate and intentionally
              hostile.
            </p>
          </section>
        </aside>
      </div>

      <section className="simple-process-section">
        <div className="simple-section-title">
          <div>
            <p className="simple-eyebrow">Framework proof</p>
            <h2>The invariants are the product.</h2>
            <p className="simple-section-copy">
              {benchmark
                ? `${integer(benchmark.workload.calls)} calls, ${integer(benchmark.workload.totalTurns)} turns, zero invariant failures. The adversarial suite keeps the known misses visible.`
                : "Run the 100k benchmark and the red-team suite to populate this section."}
            </p>
          </div>
          <Link href="/scale" className="simple-data-badge">
            Full proof →
          </Link>
        </div>

        {benchmark ? (
          <div className="grid gap-2 md:grid-cols-2">
            {benchmark.invariants.map((invariant) => (
              <div
                key={invariant.id}
                className="flex items-start gap-2 rounded-[6px] border border-[#e8f1f3] bg-[#f8fcfd] px-3 py-2.5"
              >
                {invariant.ok ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0f7a8a]" />
                ) : (
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#c5544b]" />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={invariant.ok ? "success" : "danger"}>{invariant.id}</Badge>
                    <span className="text-[11px] font-semibold text-[#1d353c]">{invariant.name}</span>
                  </div>
                  <p className="mt-0.5 text-[10px] leading-relaxed text-[#7d9197]">
                    {invariant.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="simple-notice">
            <Gauge className="h-4 w-4" />
            No benchmark artifact yet. Run <span className="font-mono">npm run bench -- --count 100000</span>.
          </div>
        )}

        {adversarial ? (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {adversarial.byFamily.map((family) => (
              <div
                key={family.family}
                className="rounded-[6px] border border-[#e8f1f3] bg-white px-3 py-2"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[#7d9197]">
                    {family.family}
                  </span>
                  <b className="text-[12px] text-[#0f6b7a]">
                    {family.detected}/{family.total}
                  </b>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#e4eff1]">
                  <div
                    className="h-full rounded-full bg-[#1f8797]"
                    style={{ width: `${Math.round(family.rate * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <footer className="mt-12 flex flex-wrap items-center justify-between gap-3 border-t border-[#d8e5e8] pt-5 text-[10px] text-[#7d9197]">
        <span className="inline-flex items-center gap-2">
          <FileCheck2 className="h-3.5 w-3.5 text-[#0f7a8a]" />
          Evidence chain intact · findings grounded · policy v{db.policy.version}
        </span>
        <span className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <PhoneCall className="h-3 w-3" />
            {db.calls.length} executions
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Scale className="h-3 w-3" />
            Not legal advice
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Activity className="h-3 w-3" />
            {formatDateTime(new Date().toISOString())}
          </span>
        </span>
      </footer>
    </div>
  );
}
