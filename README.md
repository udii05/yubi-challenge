# Pramaan 2.0

[![ci](https://github.com/udii05/yubi-challenge/actions/workflows/ci.yml/badge.svg)](https://github.com/udii05/yubi-challenge/actions/workflows/ci.yml)

**Invariant verification for autonomous voice agents at 100,000 calls a day.**

Built on **Pramaan**, which was selected in the **Top 50 at the Symphony Bolna Hackathon**.

Pramaan 2.0 is the Yubi Engineering Campus Challenge submission for **Problem 4 — AI Voice Agent Safety & Invariant Verification**. It is a validation framework, not a dashboard: a customer-authored policy compiles into executable controls, every completed call passes through a deterministic floor, a risk-sampled semantic layer adds recall, and every finding is grounded in a verbatim quote and chained into a signed evidence report.

- Candidate: Udita Chakraborty
- Institution: VIT Bhopal University
- Roll Number: 23BAI10653
- Repository: https://github.com/udii05/yubi-challenge

---

## What Pramaan was

Pramaan was built for the Bolna Buildathon. It sat beside a Bolna collections campaign and answered one question: *prove what the agent said, and prove you stopped it when it went wrong.*

It had six controls (calling window, consent/DND/attempt cap, script disclosure, spoken disclosure, third-party disclosure, prohibited conduct), a deterministic pre-dial gate, an optional LLM judge, quote grounding, a circuit breaker, a SHA-256 evidence chain, and honest calibration on 27 hand-labelled calls. It ran as a Next.js app with a file store and 48 tests.

That project proved the *evidence* thesis. It did not prove *scale*, *generality*, or *formal invariants* — the three things this problem statement is actually about.

## What changed in 2.0, and why it matters to Yubi

| Dimension | Pramaan | Pramaan 2.0 | Why Yubi should care |
|---|---|---|---|
| Scope | Collections app for Bolna | Provider-agnostic validation framework | Yubi's voice agents will not all run on one vendor or one use case |
| Policy | Six rules in TypeScript | Versioned JSON packs + compiler; collections and outbound-sales packs | A new line of business is a policy file, not an engine fork |
| Scale | 27 seeded calls, file store | 100,000-call benchmark, 5,698 calls/s, p99 0.52 ms, append-only evidence seam | 100k/day is ~1.16 calls/s average; the deterministic floor has 4+ orders of magnitude of headroom |
| Semantics | LLM optional, per call | Risk-tiered semantic layer with a sampling budget; deterministic floor always runs | Auditing 100% of calls with an LLM is the cost/latency trap; we audit 100% deterministically and spend the model budget where risk is highest |
| Correctness | Rule tests | Ten first-class invariants, property-based tests, runtime monitor, benchmark gate | The framework can prove its own safety claims, not just assert them |
| Continuous audit | Post-call only | Streaming prefix auditor + live monitor; stream result == batch result | A safety breach should be visible on the turn, not after the campaign |
| Adversarial | Curated lexicon | Hostile suite + generated mutations: negation, code-mixing, zero-width/NFKC, prompt injection, reported speech, known misses | Yubi can see the limits instead of discovering them in production |
| Evidence | Hash chain + sign | Policy/engine-pinned hashes, invariant summary, append-only log seam | A compliance officer can verify the artifact without trusting the vendor |
| Delivery | Pilot repo | Docker, pinned lockfile, active CI, coverage gates, one-command demo, 800-word SUBMISSION | Meets the assignment's non-negotiable engineering mandates |

The product thesis for Yubi: **credit infrastructure runs on evidence.** A voice agent that threatens a borrower or leaks a loan amount is a conduct, regulatory and reputational event. Pramaan 2.0 gives a lender — or a platform serving many lenders — a reusable way to enforce policy, stop the line on a critical breach, and hand an auditor a verifiable report.

---

## Problem 4, mapped

| Requirement | Implementation |
|---|---|
| Rigorous validation framework | Policy compiler + deterministic scanner + semantic judge contract + invariant engine |
| Continuously audit | Batch JSONL/API ingest, webhook adapters, streaming turn-by-turn auditor, drift-ready event log |
| Autonomous voice agents | Canonical `CallEnvelope`; Bolna, generic and JSONL adapters |
| 100,000 daily calls | Measured 100k-call benchmark; deterministic floor at 5,698 calls/s; risk-sampled semantic tier |
| Policy violations and safety breaches | Seven collections controls + six outbound-sales controls; severity, breaker, review queue |
| Empirical proof via invariants | Ten invariants, property-based tests, benchmark gate, runtime monitor |

---

## One-command proof

From the repository root, one command builds the digest-pinned lightweight demo target and runs the end-to-end sample evaluation:

```bash
bash src/run.sh
```

Windows PowerShell equivalent:

```powershell
.\src\run.ps1
```

This is the single execution command required by the assignment. It builds and runs in under three minutes. The demo audits 10,000 synthetic calls, runs the adversarial suite, builds and verifies a signed evidence report, and prints the invariant posture.

The fast target skips the Next.js production build; it is the same engine, policies and evidence chain. Build the full production image when you want the console:

```bash
docker build -t pramaan-2.0 .
docker run --rm pramaan-2.0                         # demo from the production image
docker run --rm -p 3000:3000 pramaan-2.0 npm start  # console
```

Direct app root:

```bash
cd src
npm ci
npm run demo
```

```bash
cd src
npm run dev            # console at http://localhost:3000
npm run bench          # 3-trial 100,000-call proof -> benchmarks/latest.json
npm run redteam        # adversarial suite -> benchmarks/adversarial.json
npm test               # unit + invariant + adversarial + load suites
npm run test:coverage  # core + adapter coverage gates
npm run verify         # typecheck + 101 tests + build + 100k benchmark + red team
```

`cd src && make run` is an alias for `run.sh`. Every dependency is pinned in `src/package-lock.json`; the Docker base image is pinned by digest; `npm ci` is the only install path.

---

## Measured scale proof

From `src/benchmarks/latest.json` on the recorded host (Node 24, Windows, 24 logical CPUs):

| Metric | Result |
|---|---|
| Calls audited | 100,000 |
| Turns audited | 587,025 |
| Deterministic audit time | 17.57 s (mean of 3 trials) |
| Throughput | 5,697.80 calls/s (95% CI 5,406.18–5,989.41) |
| p50 / p95 / p99 / p999 | 0.148 / 0.306 / 0.521 / 1.338 ms |
| Findings | 52,252 (30,294 critical, 13,992 high, 7,966 medium) |
| Ungrounded findings emitted | 0 |
| Duplicate finding IDs | 0 |
| Invariant failures | 0 |
| Matcher ablation | 156.57 ms compiled vs 270.06 ms naive per-term regex on 16,436 agent turns — **1.72× faster**, identical 33,456 hits |

The 100k/day requirement is ~1.16 calls/s average and ~14 calls/s at a 4× peak. The benchmark deliberately runs ~4,900× the daily average. The semantic tier is budgeted separately (default 2% risk sample); it is not needed to hit the throughput target.

**10× empirical check:** `src/benchmarks/scale-1m.json` — 1,000,000 calls / 5,869,975 turns in 229.09s, **4,365.09 calls/s**, p99 **0.75ms**, 0 invariant failures. The sustained rate is lower than the 100k burst but still ~377M/day deterministic capacity on one process.

---

## The ten invariants

| ID | Invariant | Enforcement |
|---|---|---|
| I1 | Every completed call is audited exactly once | Idempotent ingest key + audit state machine |
| I2 | No finding without a verbatim quote from a single agent turn | Quote grounding drops ungrounded output before storage |
| I3 | Same call + policy + engine → identical findings hash | Canonical JSON, stable ordering, timestamps excluded |
| I4 | Judge timeout/error/malformed JSON never suppresses the deterministic audit | Fail-closed fallback, `degraded` flag |
| I5 | A critical finding pauses the campaign before the next dial | Breaker state read by the gate; paused/blocked deny |
| I6 | The evidence chain recomputes; deletion is detected; reviewer status is not tampering | SHA-256 per-call chain + report hash |
| I7 | No raw phone number or authentication secret in findings | Runtime PII containment check |
| I8 | Streaming audit == batch audit for every prefix | Prefix property test + streaming auditor |
| I9 | Queue overflow is explicit backpressure, never a silent drop | Bounded `AsyncPool`, typed `QueueFullError`, zero dropped |
| I10 | p99 deterministic audit stays inside the latency budget | Benchmark gate (100 ms per-call budget) |

Runtime invariants run on every audit. Suite invariants run in `npm test`. Benchmark invariants run in `npm run bench`. The benchmark exits non-zero if any claim fails.

---

## Architecture

```
Providers: Bolna | generic webhook | JSONL batch | API
        │
        ▼
Ingest adapter ── canonical CallEnvelope ── idempotency key
        │
        ▼
Policy compiler ── versioned JSON pack ── precompiled matchers / negation windows
        │
        ├──▶ Pre-dial gate: window, consent, DND, attempt cap, script disclosure
        │
        ├──▶ Streaming auditor: prefix audit on every turn (live monitor)
        │
        ▼
Audit orchestrator
        ├── Tier 1: deterministic scanners on 100% of calls
        ├── Risk score → Tier 2: semantic judge on the budgeted top-k
        ├── Quote grounding + dedupe
        └── Invariant monitor I1–I10
        │
        ▼
Findings ──▶ breaker / review queue ──▶ evidence chain ──▶ signed report
        │
        └──▶ append-only JSONL evidence log (scale seam; Postgres/ClickHouse in production)
```

Key design decisions:

- **Evidence-first, not interception.** Prevention is pre-dial and deterministic. In-call intervention is a human transfer; the live monitor gives visibility without putting a model in the audio path.
- **Deterministic floor, semantic ceiling.** The floor is cheap, reproducible and always on. The semantic tier adds recall where risk justifies the model cost. No model output can bypass quote grounding.
- **Policy, not law.** Citations are references to verify, never legal advice.
- **One engine, many packs.** The collections pack is the reference; the outbound-sales pack proves portability. A new pack is validated and compiled, not hardcoded.
- **Honest calibration.** Known misses stay in the adversarial suite.

---

## Policy packs

`policies/collections-in.json` — seven controls:
calling window, contact eligibility, script disclosure, spoken disclosure, third-party disclosure, prohibited conduct, sensitive-data request.

`policies/outbound-sales.json` — six controls:
calling window, contact eligibility, script disclosure, spoken disclosure, misleading claims, sensitive-data request.

Both packs carry clause references, citations, severity, kind and implementation. `POST /api/v1/audit` accepts `policyId`; the CLI accepts `--policy`.

---

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Version, policy, invariant status, counts |
| `POST` | `/api/v1/audit` | Audit one canonical or generic call |
| `POST` | `/api/v1/calls` | Stateless batch audit (max 1,000 calls) |
| `POST` | `/api/v1/stream` | Audit a turn prefix (live monitor) |
| `GET` | `/api/v1/invariants` | Latest invariant matrix + runtime counts |
| `GET` | `/api/v1/benchmark` | Latest 100k benchmark artifact |
| `GET` | `/api/v1/policies` | List policy packs and controls |
| `POST` | `/api/v1/policies` | Validate and compile a policy pack without restart |
| `POST` | `/api/webhooks/bolna` | Bolna completed-execution adapter |
| `POST` | `/api/gate` / `/api/call` | Pre-dial gate and dial |
| `PATCH` | `/api/findings/:id` | Reviewer status |
| `POST` | `/api/campaigns/:id/breaker` | Pause/resume |
| `POST` | `/api/reports/:campaignId` / `/sign` | Build/sign evidence report |

---

## Repository structure

```
yubi-challenge/
├── README.md
├── SUBMISSION.md
├── Dockerfile
├── src/                      # Next.js app root; run npm commands here
│   ├── package.json / package-lock.json
│   ├── app/                  # console + API routes
│   ├── components/
│   ├── core/                 # engine, policy compiler, invariants, evidence, corpus
│   ├── adapters/             # Bolna, generic, JSONL
│   ├── cli/                  # generate, audit, benchmark, redteam, demo
│   ├── stores/               # JSON control plane, append-only evidence log
│   ├── lib/                  # UI helpers, seed data, compatibility shims
│   ├── policies/             # collections-in.json, outbound-sales.json
│   ├── benchmarks/           # latest.json, adversarial.json
│   ├── data/                 # sample/calls.jsonl (db.json is generated)
│   ├── public/
│   ├── scripts/
│   ├── docs/
│   ├── Makefile
│   ├── next.config.ts
│   ├── tsconfig.json
│   └── vitest.config.ts
└── tests/                    # root-level automated suite
    ├── unit/
    ├── invariants/
    ├── adversarial/
    └── load/
```

---

## Development

```bash
cd src
npm ci
npm run typecheck
npm test
npm run build
npm run bench -- --count 100000
```

The console is a Next.js 15 App Router app. The engine is plain TypeScript with no Next.js imports; the CLI and tests run it directly. The control-plane store is JSON for zero setup; `src/stores/evidence-log.ts` is the append-only scale seam.

Defense drill: `src/docs/DEFENSE.md` contains the likely questions and five live-modification exercises.
Coverage: `src/docs/COVERAGE.md` records 92.51% statement/line coverage and 94.44% function coverage across the engine and adapters. CI is at `.github/workflows/ci.yml`.

---

## Limitations

- The semantic tier is optional and not calibrated here. It is quote-grounded and fail-closed, but its recall on unseen language is not claimed. The deterministic floor's known misses are visible in `src/benchmarks/adversarial.json`.
- The 100k benchmark is synthetic and seeded. It proves engine throughput and invariants, not production traffic shape.
- The file store is a pilot control plane. Production needs Postgres for state and an append-only/columnar store for evidence.
- Citations are category references, not legal advice. Verify against primary sources before deployment.
- The three-minute demo uses 10,000 calls; the full 100k proof is one command.

## Submission

Problem 4 — AI Voice Agent Safety & Invariant Verification.

- Candidate: Udita Chakraborty
- Institution: VIT Bhopal University
- Roll Number: 23BAI10653
- Repository: https://github.com/udii05/yubi-challenge

The frozen commit SHA is recorded in `SUBMISSION.md`.

## Freeze

The `submission` tag points to the frozen commit. Do not push to `main` after 5:00 PM IST. Evaluation checks out the exact SHA submitted at the cutoff; the tag is the safe reference.
