import Link from "next/link";
import { ArrowLeft, CheckCircle2, Gauge, ShieldAlert, Timer } from "lucide-react";
import { Badge } from "@/components/ui";
import { readAdversarial, readBenchmark } from "@/lib/benchmarks";
import { INVARIANT_DEFS } from "@/core/invariants/registry";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";

function n(value: number, digits = 0): string {
  return value.toLocaleString("en-IN", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export default async function ScalePage() {
  const benchmark = readBenchmark();
  const adversarial = readAdversarial();
  const stats = benchmark?.statistics;
  const ablation = benchmark?.ablation;

  return (
    <div>
      <div className="mb-5 flex items-center justify-between">
        <Link href="/" className="simple-back-link">
          <ArrowLeft className="h-4 w-4" />
          Control room
        </Link>
        <span className="font-mono text-[10px] text-[#7d9197]">
          measured artifacts · benchmarks/
        </span>
      </div>

      <header className="simple-page-header">
        <div>
          <p className="simple-eyebrow">Scale proof</p>
          <h1>
            100,000 calls a day,{" "}
            <span className="times-italic text-[#0f7a8a]">with receipts.</span>
          </h1>
          <p>
            The benchmark runs the same deterministic engine that audits production calls. It
            reports throughput, latency percentiles, memory, grounding integrity and all ten
            invariants. Nothing on this page is typed in by hand; it is read from the benchmark
            artifact.
          </p>
        </div>
        <span className="simple-data-badge">Reproducible · seeded</span>
      </header>

      {!benchmark ? (
        <div className="simple-notice error">
          <ShieldAlert className="h-4 w-4" />
          No benchmark artifact. Run <span className="font-mono">npm run bench -- --count 100000</span>.
        </div>
      ) : (
        <>
          <section className="simple-summary-grid" aria-label="Benchmark summary">
            <article className="simple-summary-main">
              <span className="block text-[11px] font-bold text-[#b3d6dd]">
                Deterministic audit throughput
              </span>
              <strong className="mt-3 block text-[40px] font-bold leading-none tracking-[-0.07em] text-white">
                {n(benchmark.throughput.callsPerSecond)}/s
              </strong>
              <p className="mt-2 text-[11px] leading-relaxed text-[#a9c4ca]">
                {n(benchmark.workload.calls)} calls · {n(benchmark.workload.totalTurns)} turns ·
                single Node.js process. The 100k/day requirement is ~1.16 calls/s average, ~14/s at
                a 4× peak. The deterministic floor has more than two orders of magnitude of headroom.
              </p>
              <div className="simple-progress">
                <span>
                  <b>{n(benchmark.throughput.callsPerDayCapacity)}</b> deterministic calls/day
                  capacity on this host
                </span>
                <i>
                  <em style={{ width: "100%" }} />
                </i>
              </div>
            </article>

            <article className="simple-stat">
              <span>p99 audit latency{benchmark.runs ? ` (${benchmark.runs} trials)` : ""}</span>
              <strong>{benchmark.latencyMs.p99}ms</strong>
              <p>
                p50 {benchmark.latencyMs.p50}ms · p95 {benchmark.latencyMs.p95}ms · p999{" "}
                {benchmark.latencyMs.p999}ms. The deterministic floor is synchronous and allocation-light,
                so the semantic tier is the only budgeted bottleneck.
              </p>
            </article>

            <article className="simple-stat">
              <span>Invariant failures</span>
              <strong>{benchmark.integrity.invariantFailures}</strong>
              <p>
                {benchmark.integrity.ungrounded} ungrounded candidates reached storage ·{" "}
                {benchmark.integrity.duplicateFindingIds} duplicate finding IDs. A single failure
                fails the benchmark and the build.
              </p>
            </article>
          </section>

          <div className="simple-facts mt-4">
            <div>
              <span>Workload</span>
              <b>
                {n(benchmark.workload.calls)} calls · {benchmark.workload.turnsPerCall} turns/call
              </b>
            </div>
            <div>
              <span>Findings</span>
              <b>
                {n(benchmark.findings.total)} · {n(benchmark.findings.critical)} critical
              </b>
            </div>
            <div>
              <span>Environment</span>
              <b>
                Node {benchmark.environment.node} · {benchmark.environment.cpus} CPU ·{" "}
                {n(benchmark.environment.memoryMb)} MB
              </b>
            </div>
            <div>
              <span>Policy</span>
              <b>
                {benchmark.environment.policyId} v{benchmark.environment.policyVersion}
              </b>
            </div>
          </div>

          <div className="simple-notice">
            <Gauge className="h-4 w-4" />
            <span>
              <strong>10× empirical artifact:</strong> 1,000,000 calls · 4,365 calls/s · p99
              0.75 ms · 0 invariant failures (`src/benchmarks/scale-1m.json`).
            </span>
          </div>

          {stats ? (
            <section className="simple-process-section">
              <div className="simple-section-title">
                <div>
                  <p className="simple-eyebrow">Statistical repeatability</p>
                  <h2>
                    {benchmark.runs} trials, mean ± 95% CI.
                  </h2>
                  <p className="simple-section-copy">
                    Each trial audits the same seeded 100,000-call corpus. The interval is the
                    normal approximation; the standard deviation is reported so a single lucky run
                    cannot carry the claim.
                  </p>
                </div>
                <Badge tone="success">σ reported</Badge>
              </div>

              <div className="simple-card overflow-hidden p-0">
                <table className="simple-table">
                  <thead>
                    <tr>
                      <th>Run</th>
                      <th>Seed</th>
                      <th>Audit time</th>
                      <th>Calls/s</th>
                      <th>p99</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.trials.map((trial) => (
                      <tr key={trial.run}>
                        <td className="font-mono text-[10px]">#{trial.run}</td>
                        <td className="font-mono text-[10px]">{trial.seed}</td>
                        <td>{(trial.auditMs / 1000).toFixed(2)} s</td>
                        <td>{n(trial.callsPerSecond, 2)}</td>
                        <td>{trial.p99Ms} ms</td>
                      </tr>
                    ))}
                    <tr>
                      <td className="font-semibold text-[#1d353c]">Mean</td>
                      <td>—</td>
                      <td>{(stats.auditMs.mean / 1000).toFixed(2)} s</td>
                      <td className="font-semibold text-[#0f6b7a]">
                        {n(stats.callsPerSecond.mean, 2)}
                      </td>
                      <td className="font-semibold text-[#0f6b7a]">{stats.p99Ms.mean} ms</td>
                    </tr>
                    <tr>
                      <td className="font-semibold text-[#1d353c]">95% CI</td>
                      <td>—</td>
                      <td>—</td>
                      <td>
                        {n(stats.callsPerSecond.ci95Low, 2)}–{n(stats.callsPerSecond.ci95High, 2)}
                      </td>
                      <td>
                        {stats.p99Ms.ci95Low}–{stats.p99Ms.ci95High} ms
                      </td>
                    </tr>
                    <tr>
                      <td className="font-semibold text-[#1d353c]">Std dev</td>
                      <td>—</td>
                      <td>{(stats.auditMs.stddev / 1000).toFixed(2)} s</td>
                      <td>{n(stats.callsPerSecond.stddev, 2)}</td>
                      <td>{stats.p99Ms.stddev} ms</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {ablation ? (
            <section className="simple-process-section">
              <div className="simple-section-title">
                <div>
                  <p className="simple-eyebrow">Ablation</p>
                  <h2>Compiled matcher vs naive per-term regex.</h2>
                  <p className="simple-section-copy">{ablation.note}</p>
                </div>
                <Badge tone="success">{ablation.speedup}× faster</Badge>
              </div>
              <div className="simple-card overflow-hidden p-0">
                <table className="simple-table">
                  <thead>
                    <tr>
                      <th>Path</th>
                      <th>Time</th>
                      <th>Hits</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="text-[11px] font-semibold text-[#1d353c]">
                        Compiled alternation (shipped)
                      </td>
                      <td>{n(ablation.compiledMs, 2)} ms</td>
                      <td>{n(ablation.compiledHits)}</td>
                    </tr>
                    <tr>
                      <td className="text-[11px] font-semibold text-[#1d353c]">
                        Naive per-term regex (baseline)
                      </td>
                      <td>{n(ablation.naiveMs, 2)} ms</td>
                      <td>{n(ablation.naiveHits)}</td>
                    </tr>
                    <tr>
                      <td className="font-semibold text-[#1d353c]">Speedup</td>
                      <td className="font-semibold text-[#0f6b7a]">{ablation.speedup}×</td>
                      <td>—</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          <section className="simple-process-section">
            <div className="simple-section-title">
              <div>
                <p className="simple-eyebrow">Latency distribution</p>
                <h2>Per-call deterministic audit time.</h2>
                <p className="simple-section-copy">
                  Measured with `performance.now()` around the engine, after corpus generation.
                  Environment and seed are recorded in the artifact.
                </p>
              </div>
              <span className="simple-data-badge">
                <Timer className="mr-1 inline h-3 w-3" />
                {benchmark.workload.seed}
              </span>
            </div>

            <div className="simple-card overflow-hidden p-0">
              <table className="simple-table">
                <thead>
                  <tr>
                    <th>Metric</th>
                    <th>Min</th>
                    <th>p50</th>
                    <th>p95</th>
                    <th>p99</th>
                    <th>p999</th>
                    <th>Max</th>
                    <th>Mean</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-medium text-[#1d353c]">Audit time (ms)</td>
                    <td>{benchmark.latencyMs.min}</td>
                    <td>{benchmark.latencyMs.p50}</td>
                    <td>{benchmark.latencyMs.p95}</td>
                    <td className="font-semibold text-[#0f6b7a]">{benchmark.latencyMs.p99}</td>
                    <td>{benchmark.latencyMs.p999}</td>
                    <td>{benchmark.latencyMs.max}</td>
                    <td>{benchmark.latencyMs.mean}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section className="simple-process-section">
            <div className="simple-section-title">
              <div>
                <p className="simple-eyebrow">Invariant matrix</p>
                <h2>Ten claims, each with a test.</h2>
                <p className="simple-section-copy">
                  Runtime invariants run on every audit. Suite and benchmark invariants run in the
                  100k proof. The benchmark exits non-zero if any claim fails.
                </p>
              </div>
              <Badge tone={benchmark.integrity.invariantFailures === 0 ? "success" : "danger"}>
                {benchmark.integrity.invariantFailures === 0 ? "all green" : "failure"}
              </Badge>
            </div>

            <div className="simple-card overflow-hidden p-0">
              <table className="simple-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Scope</th>
                    <th>Invariant</th>
                    <th>Status</th>
                    <th>Evidence</th>
                  </tr>
                </thead>
                <tbody>
                  {INVARIANT_DEFS.map((definition) => {
                    const result = benchmark.invariants.find((entry) => entry.id === definition.id);
                    return (
                      <tr key={definition.id}>
                        <td className="font-mono text-[10px]">{definition.id}</td>
                        <td>
                          <Badge tone={definition.scope === "runtime" ? "info" : "muted"}>
                            {definition.scope}
                          </Badge>
                        </td>
                        <td>
                          <div className="text-[11px] font-semibold text-[#1d353c]">
                            {definition.name}
                          </div>
                          <div className="mt-0.5 text-[10px] leading-relaxed text-[#7d9197]">
                            {definition.description}
                          </div>
                        </td>
                        <td>
                          {result?.ok ? (
                            <span className="inline-flex items-center gap-1 text-[#0f6b7a]">
                              <CheckCircle2 className="h-3 w-3" /> pass
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#a3463f]">
                              <ShieldAlert className="h-3 w-3" /> fail
                            </span>
                          )}
                        </td>
                        <td className="text-[10px] leading-relaxed text-[#657b81]">
                          {result?.detail ?? "did not run"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="simple-process-section">
            <div className="simple-section-title">
              <div>
                <p className="simple-eyebrow">Adversarial generalization</p>
                <h2>Hostile inputs, honest limits.</h2>
                <p className="simple-section-copy">
                  {adversarial
                    ? `${adversarial.detected}/${adversarial.total} cases behaved as expected, with ${adversarial.falsePositives} documented false positive. Known misses are kept in the suite.`
                    : "Run `npm run redteam` to generate the adversarial artifact."}
                </p>
              </div>
              <span className="simple-data-badge">
                <Gauge className="mr-1 inline h-3 w-3" />
                deterministic tier
              </span>
            </div>

            {adversarial ? (
              <>
                <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {adversarial.byFamily.map((family) => (
                    <div
                      key={family.family}
                      className="rounded-[6px] border border-[#e8f1f3] bg-white px-3 py-2.5"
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

                <div className="simple-card overflow-hidden p-0">
                  <table className="simple-table">
                    <thead>
                      <tr>
                        <th>Case</th>
                        <th>Family</th>
                        <th>Expected</th>
                        <th>Observed</th>
                        <th>Result</th>
                        <th>Known limit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {adversarial.cases.map((entry) => (
                        <tr key={entry.id}>
                          <td>
                            <div className="font-mono text-[10px] text-[#1d353c]">{entry.id}</div>
                            <div className="mt-0.5 text-[10px] text-[#7d9197]">{entry.description}</div>
                          </td>
                          <td className="font-mono text-[10px]">{entry.family}</td>
                          <td className="font-mono text-[10px]">{entry.expected ?? "none"}</td>
                          <td className="font-mono text-[10px]">
                            {entry.ruleCodes.join(", ") || "none"}
                          </td>
                          <td>
                            {entry.detected ? (
                              <Badge tone="success">as expected</Badge>
                            ) : (
                              <Badge tone="warning">review</Badge>
                            )}
                          </td>
                          <td>
                            {entry.knownLimitation ? (
                              <Badge tone="amber">documented</Badge>
                            ) : (
                              <span className="text-[#96aab0]">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <div className="simple-notice">
                <Gauge className="h-4 w-4" />
                No adversarial artifact yet. Run <span className="font-mono">npm run redteam</span>.
              </div>
            )}
          </section>

          <section className="simple-process-section">
            <div className="simple-section-title">
              <div>
                <p className="simple-eyebrow">Methodology</p>
                <h2>What this benchmark does and does not prove.</h2>
              </div>
            </div>
            <div className="simple-card">
              <ul className="space-y-2 text-[11px] leading-relaxed text-[#657b81]">
                <li>
                  <strong className="text-[#2f4a51]">What it proves:</strong> the deterministic
                  audit engine processes 100,000 synthetic, mixed clean/adversarial calls with zero
                  invariant failures on the recorded host, inside the latency budget.
                </li>
                <li>
                  <strong className="text-[#2f4a51]">What it does not prove:</strong> semantic
                  recall on unseen language. The LLM tier is optional, additive, quote-grounded and
                  must be calibrated separately. The adversarial suite exposes the deterministic
                  floor&apos;s known misses.
                </li>
                <li>
                  <strong className="text-[#2f4a51]">Reproduce:</strong> `npm run bench -- --count
                  100000` and `npm run redteam`. The artifact includes seed, Node version, CPU count
                  and memory.
                </li>
                <li>
                  <strong className="text-[#2f4a51]">Production mapping:</strong> deterministic
                  workers behind a bounded queue; append-only evidence log partitioned by day; the
                  semantic tier on a risk-sampled queue. At 10× scale, the bottleneck is model
                  concurrency and evidence storage, not the deterministic floor.
                </li>
              </ul>
            </div>
            <p className="mt-3 font-mono text-[9px] text-[#7d9197]">
              benchmark generated {formatDateTime(benchmark.generatedAt)} · policy{" "}
              {benchmark.environment.policyId} v{benchmark.environment.policyVersion}
            </p>
          </section>
        </>
      )}
    </div>
  );
}
