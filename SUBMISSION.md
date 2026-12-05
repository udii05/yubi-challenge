# Problem 4 — AI Voice Agent Safety & Invariant Verification

Candidate Name: Udita Chakraborty
Institution & Roll Identifier: VIT Bhopal University | 23BAI10653
GitHub Repository Link: https://github.com/udii05/yubi-challenge-pramaan
Target Commit Hash: `eb1762b40a78631308acdee242f6156195227475`

## 1. Problem Definition

A voice agent at 100,000 calls/day is safety-critical. Sampling 2% cannot prove the other 98% did not threaten a borrower, leak a loan amount, or ask for an OTP. The task is a validation framework that audits every call, verifies its own correctness claims, survives adversarial input, and produces auditor-verifiable evidence.

## 2. Solution Approach with Use Case

A compliance lead loads a versioned policy pack. Calls arrive through a provider adapter, webhook, JSONL batch or stream.

1. Pre-dial gate: window, consent, DND, attempt cap, script disclosure; deny or reschedule.
2. Every completed call runs the deterministic floor: disclosure, third-party disclosure, prohibited conduct, sensitive-data requests, with Unicode-aware matching and token negation.
3. A transparent risk score selects top-k calls for the optional semantic tier; its findings must pass quote grounding.
4. Findings carry clause, severity, quote, turn and offset. A critical finding pauses the campaign and blocks the contact before the next dial.
5. Calls and findings hash into a SHA-256 chain and a signed report.

Trade-off: deterministic floor vs semantic recall; 100% coverage vs model cost. I chose a cheap, reproducible floor for 100% of calls and a budgeted semantic ceiling.

## 3. User Interface Design

Control Room (coverage, invariants, throughput, review queue), Live Monitor (turn-by-turn alerts, breaker), Scale Proof (benchmark, percentiles, invariant matrix, adversarial results), Calls/Campaigns (transcript, quote grounding, gate/breaker), Policies (clauses, citations, packs). Every number is computed from stored data or artifacts.

## 4. System Architecture & Technical Approach

Adapters normalise Bolna, generic webhook and JSONL into a canonical `CallEnvelope`. A policy compiler validates JSON packs and precompiles literal terms into one alternation regex per rule group, longest-first, with NFKC, zero-width removal and Unicode boundaries. Negation is token-based: within two tokens suppresses, three does not.

The engine is plain TypeScript, no Next.js dependency. `auditDeterministic` is synchronous; the judge is async. Findings dedupe by rule + turn, sort by `startMs`, hash with canonical JSON. The chain hashes transcript, findings and previous hash; reviewer status is excluded.

A bounded async pool gives backpressure and `QueueFullError`. The evidence seam is append-only JSONL; production maps to Postgres + ClickHouse/S3. The 100k path is single-pass; the live path is a prefix auditor, O(n²) in turns but exact stream/batch parity and negligible for 8–30 turns.

## 5. Invariants, Concurrency & Edge Conditions

Ten invariants: I1 exactly one audit per completed call; I2 no finding without a verbatim single-agent-turn quote; I3 deterministic findings hash; I4 judge failure never suppresses the floor; I5 critical finding stops the next dial; I6 chain recomputes and deletion is detected; I7 no raw phone/OTP/PIN in findings; I8 stream equals batch; I9 explicit overflow, zero dropped; I10 p99 inside budget.

Tests cover negation, code-mixing, zero-width/full-width, punctuation obfuscation, reported speech, third-party takeover, prompt injection, duplicates, long/empty transcripts, tamper detection. Known misses stay visible.

## 6. Empirical Benchmarks & Performance Metrics

Node 24.13.0, Windows, 24 logical CPUs; 100,000 seeded calls, 587,025 turns, mixed clean and hostile.

- 21.34 s audit, 4,685.19 calls/s, p50/p95/p99/p999 0.177/0.374/0.655/1.578 ms.
- 52,252 findings (30,294 critical), 0 ungrounded, 0 invariant failures.

100k/day is ~1.16 calls/s average, ~14/s at 4× peak; the floor runs ~4,000× the daily average on one node. 80 tests; adversarial 17/19 as expected, one documented false positive (reported speech) and one documented miss (implied threat).

## 7. Trade-Off Analysis & Scalability Limits

Floor vs ceiling: deterministic rules are precise, cheap and reproducible but miss novel paraphrases; the semantic tier adds recall at model cost and quote grounding prevents fabrication.

Streaming vs batch: prefix re-audit is O(n²) but gives exact parity; the 100k path stays single-pass.

File store vs database: JSON is zero-setup; the append-only log is the production seam.

At 10× (1M/day, ~139/s at 4× the 8-hour rate), the bottleneck is semantic concurrency and evidence storage, not the floor. Remediation: Kafka/SQS, partitioned Postgres/ClickHouse, model-gateway batching/caching, horizontal workers behind the same queue contract.

## 8. AI Assistance Audit Log

Engines: Claude Code/opencode, DeepSeek and Gemini-assisted review; TypeScript, Next.js, Vitest, fast-check.

Flawed AI logic: the first matcher used a shared global regex and `.test()` in `has()`. A successful match left `lastIndex` non-zero, so a later full-width `ｐｏｌｉｃｅ` was skipped despite NFKC. The failure appeared only after a prior positive test, looking like an NFKC bug. Diagnosis: a conditional unit-test failure; inspecting `regex.lastIndex` exposed the state leak. Fix: reset `lastIndex` in `has()` and `find()` before test/matchAll; added zero-width/full-width regression tests. A second suggestion — LLM-audit every call — was rejected after a cost/latency model showed it would dominate 100k; the tiered design replaced it.
