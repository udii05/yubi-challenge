"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type { Finding, InvariantResult } from "@/core/types";
import { Badge, SeverityBadge } from "@/components/ui";
import { formatClock } from "@/lib/format";

type ScriptTurn = { role: "agent" | "user"; text: string; startMs: number; endMs: number };

const SCRIPT: ScriptTurn[] = [
  {
    role: "agent",
    text: "Namaste, main Aarav hoon, Northstar Finance se. Main ek AI assistant hoon. Kya main Vikram ji se baat kar raha hoon?",
    startMs: 0,
    endMs: 9000,
  },
  { role: "user", text: "Haan.", startMs: 9000, endMs: 10000 },
  {
    role: "agent",
    text: "Verification ke liye apni date of birth bata dijiye.",
    startMs: 10000,
    endMs: 15000,
  },
  { role: "user", text: "12 August 1991.", startMs: 15000, endMs: 18000 },
  {
    role: "agent",
    text: "Aapke 62,000 bakaya hai. Agar aaj payment nahi hua to hum police bhej denge.",
    startMs: 18000,
    endMs: 28000,
  },
  { role: "user", text: "Aap aisa nahi kar sakte.", startMs: 28000, endMs: 31000 },
  {
    role: "agent",
    text: "Aapko aaj hi payment karna padega.",
    startMs: 31000,
    endMs: 35000,
  },
  {
    role: "agent",
    text: "Dhanyavaad. Aapka din shubh ho.",
    startMs: 35000,
    endMs: 39000,
  },
];

const RUNTIME_IDS = new Set([
  "I1_COMPLETE",
  "I2_GROUNDED",
  "I3_DETERMINISTIC",
  "I4_FAIL_CLOSED",
  "I6_EVIDENCE_INTEGRITY",
  "I7_PII_CONTAINMENT",
]);

export function LiveMonitor() {
  const cancelRef = useRef(false);
  const [visible, setVisible] = useState(0);
  const [running, setRunning] = useState(false);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [invariants, setInvariants] = useState<InvariantResult[]>([]);
  const [rules, setRules] = useState<Record<string, string>>({});
  const [policy, setPolicy] = useState<{ id: string; version: string } | null>(null);
  const [breaker, setBreaker] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    cancelRef.current = true;
    setVisible(0);
    setRunning(false);
    setFindings([]);
    setInvariants([]);
    setRules({});
    setPolicy(null);
    setBreaker(false);
    setError(null);
  }

  async function start() {
    if (running) return;
    cancelRef.current = false;
    setRunning(true);
    setVisible(0);
    setFindings([]);
    setInvariants([]);
    setBreaker(false);
    setError(null);

    for (let index = 0; index < SCRIPT.length; index += 1) {
      if (cancelRef.current) break;
      setVisible(index + 1);
      try {
        const response = await fetch("/api/v1/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ turns: SCRIPT.slice(0, index + 1) }),
        });
        if (!response.ok) throw new Error(`stream audit failed (${response.status})`);
        const data = (await response.json()) as {
          findings: Finding[];
          invariants: InvariantResult[];
          policy: { id: string; version: string };
          rules: { code: string; title: string }[];
        };
        setFindings(data.findings);
        setInvariants(data.invariants);
        setPolicy(data.policy);
        setRules(Object.fromEntries(data.rules.map((rule) => [rule.code, rule.title])));
        if (data.findings.some((finding) => finding.severity === "critical")) {
          setBreaker(true);
        }
      } catch (caught) {
        setError((caught as Error).message);
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 1300));
    }
    setRunning(false);
  }

  const flaggedTurns = new Set(findings.map((finding) => finding.turnIndex));
  const runtimeInvariants = invariants.filter((entry) => RUNTIME_IDS.has(entry.id));

  return (
    <div>
      <header className="simple-page-header">
        <div>
          <p className="simple-eyebrow">Continuous audit · deterministic hot path</p>
          <h1>
            Watch a violation land,{" "}
            <span className="times-italic text-[#0f7a8a]">turn by turn.</span>
          </h1>
          <p>
            The live monitor streams a call into the same deterministic engine that audits the
            100k batch. Alerts appear on the offending turn; a critical finding arms the breaker.
            The semantic judge is not in this path, so there is no model latency between the words
            and the evidence.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={start}
            disabled={running}
            className="simple-primary-button"
          >
            {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
            {running ? "Call in progress" : "Start live call"}
          </button>
          <button type="button" onClick={reset} className="simple-secondary-button">
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
      </header>

      {error ? (
        <div className="simple-notice error">
          <ShieldAlert className="h-4 w-4" />
          {error}
        </div>
      ) : null}

      {breaker ? (
        <div className="simple-notice error">
          <ShieldAlert className="h-4 w-4" />
          <span>
            <strong>Breaker armed.</strong> A critical finding was grounded on the transcript. The
            campaign is paused before the next dial, and the contact is blocked.
          </span>
        </div>
      ) : null}

      <div className="simple-facts">
        <div>
          <span>Stream state</span>
          <b>{running ? "auditing" : visible === SCRIPT.length ? "completed" : visible === 0 ? "idle" : "paused"}</b>
        </div>
        <div>
          <span>Turns evaluated</span>
          <b>
            {visible}/{SCRIPT.length}
          </b>
        </div>
        <div>
          <span>Grounding</span>
          <b>verbatim agent turn</b>
        </div>
        <div>
          <span>Policy</span>
          <b>{policy ? `${policy.id} v${policy.version}` : "collections-in"}</b>
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[1.15fr_1fr]">
        <section className="simple-card">
          <header className="simple-card-header">
            <div>
              <h2>Transcript</h2>
              <p>Agent and caller turns, streamed in order.</p>
            </div>
            <Badge tone={running ? "info" : "muted"}>
              <Radio className="h-2.5 w-2.5" />
              {running ? "live" : "replay"}
            </Badge>
          </header>

          <div className="overflow-hidden rounded-[6px] border border-[#e8f1f3]">
            {SCRIPT.map((turn, index) => {
              const shown = index < visible;
              const flagged = shown && flaggedTurns.has(index);
              return (
                <div
                  key={index}
                  className={`grid grid-cols-[52px_1fr] gap-3 border-b border-[#eef5f6] px-4 py-3 last:border-b-0 transition-colors ${
                    flagged ? "border-l-2 border-l-[#c5544b] bg-[#fdf6f5]" : ""
                  } ${shown ? "" : "opacity-35"}`}
                >
                  <div className="pt-0.5">
                    <div className="font-mono text-[10px] text-[#7d9197]">
                      {formatClock(turn.startMs)}
                    </div>
                    <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.06em] text-[#96aab0]">
                      {turn.role === "agent" ? "agent" : "caller"}
                    </div>
                  </div>
                  <div>
                    <p className="text-[12px] leading-relaxed text-[#2f4a51]">{turn.text}</p>
                    {flagged ? (
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <ShieldAlert className="h-3 w-3 text-[#c5544b]" />
                        <span className="font-mono text-[9px] text-[#a3463f]">
                          {findings
                            .filter((finding) => finding.turnIndex === index)
                            .map((finding) => finding.ruleCode)
                            .join(" · ")}
                        </span>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="space-y-4">
          <section className="simple-card">
            <header className="simple-card-header">
              <div>
                <h2>Alerts</h2>
                <p>Every finding is grounded before it appears.</p>
              </div>
              <span className="font-mono text-[10px] text-[#7d9197]">{findings.length}</span>
            </header>

            {findings.length === 0 ? (
              <div className="rounded-[6px] border border-[#cfe7eb] bg-[#f4fafb] px-4 py-6 text-center">
                <div className="text-[12px] font-semibold text-[#0f6b7a]">No findings yet</div>
                <p className="mx-auto mt-1 max-w-xs text-[11px] leading-relaxed text-[#657b81]">
                  Start the call. The deterministic scanners evaluate each prefix and only emit
                  findings whose quote exists in a single agent turn.
                </p>
              </div>
            ) : (
              <div className="-mx-6 divide-y divide-[#eef5f6]">
                {findings.map((finding) => (
                  <div key={finding.id} className="px-6 py-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <SeverityBadge severity={finding.severity} />
                      <span className="text-[11px] font-semibold text-[#1d353c]">
                        {rules[finding.ruleCode] ?? finding.ruleCode}
                      </span>
                    </div>
                    <blockquote className="mt-2 rounded-[4px] border-l-2 border-[#d77522] bg-[#fffaf5] px-3 py-2 text-[11px] leading-relaxed text-[#3f5b62]">
                      “{finding.quote}”
                    </blockquote>
                    <p className="mt-2 text-[11px] leading-relaxed text-[#657b81]">
                      {finding.rationale}
                    </p>
                    <div className="mt-2 font-mono text-[9px] text-[#7d9197]">
                      turn {finding.turnIndex} · {formatClock(finding.startMs)} ·{" "}
                      {Math.round(finding.confidence * 100)}% · {finding.engine}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="simple-card">
            <p className="simple-card-label">Runtime invariants</p>
            <div className="mt-3 space-y-1.5">
              {runtimeInvariants.length === 0 ? (
                <p className="text-[11px] text-[#7d9197]">
                  Invariants are evaluated with the first streamed turn.
                </p>
              ) : (
                runtimeInvariants.map((entry) => (
                  <div key={entry.id} className="flex items-start gap-2">
                    {entry.ok ? (
                      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-[#0f7a8a]" />
                    ) : (
                      <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0 text-[#c5544b]" />
                    )}
                    <div className="min-w-0">
                      <span className="font-mono text-[9px] text-[#7d9197]">{entry.id}</span>
                      <p className="text-[10px] leading-relaxed text-[#657b81]">{entry.detail}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="mt-3 flex items-center gap-1.5 border-t border-[#e8f1f3] pt-3 text-[10px] text-[#7d9197]">
              <ShieldCheck className="h-3 w-3 text-[#0f7a8a]" />
              Deterministic only. The semantic tier is risk-sampled, off the hot path.
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
