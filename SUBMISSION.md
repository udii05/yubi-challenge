# Problem 4 — AI Voice Agent Safety & Invariant Verification

Candidate Name: Udita Chakraborty
Institution & Roll Identifier: VIT Bhopal University | 23BAI10653
GitHub Repository Link: https://github.com/udii05/yubi-challenge-pramaan
Target Commit Hash: `f61f7b59f6d6a70c35e1b8d2f448367f41928dc0`

## 1. Problem Definition

A voice agent at 100,000 calls/day is safety-critical. Sampling 2% cannot prove the other 98% did not threaten a borrower, leak a loan amount or ask for an OTP. The task: a validation framework that audits every call, verifies its own correctness claims, survives adversarial input and produces auditor-verifiable evidence.

## 2. Solution Approach with Use Case

A compliance lead loads a policy pack; calls arrive via adapter, webhook, JSONL or stream.

1. Pre-dial gate: window, consent, DND, attempt cap, script disclosure; deny or reschedule.
2. Every completed call runs the deterministic floor: disclosure, third-party disclosure, prohibited conduct, sensitive-data requests, with Unicode matching and token negation.
3. A transparent risk score selects top-k calls for the optional semantic tier; its findings must pass quote grounding.
4. Findings carry clause, severity, quote, turn and offset. A critical finding pauses the campaign and blocks the contact before the next dial.
5. Calls and findings hash into a SHA-256 chain and a signed report.

Trade-off: deterministic floor vs semantic recall; 100% coverage vs model cost. I chose a cheap, reproducible floor for all calls and a budgeted semantic ceiling.

## 3. User Interface Design

Control Room (coverage, invariants, throughput, review queue), Live Monitor (turn-by-turn alerts, breaker), Scale Proof (benchmark, percentiles, invariant matrix, adversarial results), Calls/Campaigns (transcript, grounding, gate/breaker) and Policies (clauses, citations, packs). All numbers come from stored data or artifacts.

## 4. System Architecture & Technical Approach

Adapters normalise Bolna, webhook and JSONL into a canonical `CallEnvelope`. Formally, an audit is `A(C, P) → (F, H)`: `C` is the canonical call, `P` the compiled policy, `F` the grounded findings and `H` the evidence hash. A finding is valid only if its quote is a substring of one agent turn; repeated runs must yield the same `F` and `H`.

A policy compiler validates JSON packs and precompiles literal terms into one alternation regex per rule group, longest-first, with NFKC, zero-width removal and Unicode boundaries. Negation is token-based: within two tokens suppresses, three does not. The hot path is synchronous TypeScript with precompiled regexes, `Map`/`Set` lookups, token offsets, canonical JSON and SHA-256; only the optional judge is async, isolated by a bounded pool.

The 100k path is single-pass; the live path is a prefix auditor, O(n²) in turns but exact stream/batch parity and negligible for 8–30 turns. The evidence seam is append-only JSONL; production maps to Postgres + ClickHouse/S3.

## 5. Invariants, Concurrency & Edge Conditions

Ten invariants: I1 one audit per completed call; I2 no finding without a verbatim single-agent-turn quote; I3 deterministic findings hash; I4 judge failure never suppresses the floor; I5 critical finding stops the next dial; I6 chain recomputes and deletion is detected; I7 no raw phone/OTP/PIN in findings; I8 stream equals batch; I9 explicit overflow, zero dropped; I10 p99 inside budget.

Tests cover negation, code-mixing, zero-width/full-width, punctuation obfuscation, reported speech, third-party takeover, prompt injection, duplicates, long/empty transcripts and tamper detection. Generated fast-check mutations test zero-width insertion, mixed case and Unicode folding. Known misses stay visible.

## 6. Empirical Benchmarks & Performance Metrics

Environment: Node 24.13.0, Windows, 24 logical CPUs. Baseline: 100,000 seeded synthetic calls, 587,025 turns (≈5.9 turns/call), hostile mix; this is an engine benchmark, not a production traffic estimate.

- 23.50 s audit, 4,519.52 calls/s, p50/p95/p99/p999 0.181/0.401/0.722/1.653 ms.
- 52,252 findings (30,294 critical), 0 ungrounded, 0 invariant failures.

100k/day is ~1.16 calls/s average, ~14/s at 4× peak; the floor runs ~3,900× the daily average. 84 tests; adversarial 17/19 as expected, one documented false positive (reported speech) and one documented miss (implied threat).

## 7. Trade-Off Analysis & Scalability Limits

Floor vs ceiling: deterministic rules are precise, cheap and reproducible but miss novel paraphrases; the semantic tier adds recall at model cost and grounding prevents fabrication.

Streaming vs batch: prefix re-audit is O(n²) but gives exact parity; the 100k path stays single-pass.

File store vs database: JSON is zero-setup; the append-only log is the production seam.

At 10× (1M/day, ~139/s at 4× the 8-hour rate), the bottleneck is semantic concurrency and evidence storage. Remediation: Kafka/SQS, partitioned Postgres/ClickHouse, model-gateway batching/caching and horizontal workers behind the same queue contract.

## 8. AI Assistance Audit Log

Engines: Claude Code/opencode, DeepSeek, Gemini-assisted review; TypeScript, Next.js, Vitest, fast-check.

Flawed AI logic: the first matcher used a shared global regex and `.test()` in `has()`. A successful match left `lastIndex` non-zero, so a later full-width `ｐｏｌｉｃｅ` was skipped despite NFKC. The failure appeared only after a prior positive test, looking like an NFKC bug. Diagnosis: a conditional test failure; inspecting `regex.lastIndex` exposed the state leak. Fix: reset `lastIndex` in `has()` and `find()` before test/matchAll; added zero-width/full-width regression tests.
