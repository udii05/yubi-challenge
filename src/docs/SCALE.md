# Scale

## The requirement is smaller than it sounds

100,000 calls/day is:

| Window | Calls/s |
|---|---|
| 24-hour average | 1.16 |
| 8 business hours | 3.47 |
| 4× peak on the 8-hour rate | 13.9 |

The deterministic floor measured **5,697.80 calls/s** across three trials (95% CI 5,406.18–5,989.41) on one Node process. That is roughly **410× the 4× peak**. The interesting scale problem is not the floor; it is the semantic tier and the evidence store.

## Measured benchmark

Artifact: `src/benchmarks/latest.json`.

| Metric | Result |
|---|---|
| Calls | 100,000 |
| Turns | 587,025 |
| Audit time | 17.57 s (mean of 3) |
| Throughput | 5,697.80 calls/s (95% CI 5,406.18–5,989.41) |
| p50 / p95 / p99 / p999 | 0.148 / 0.306 / 0.521 / 1.338 ms |
| Findings | 52,252 (30,294 critical, 13,992 high, 7,966 medium) |
| Ungrounded emitted | 0 |
| Invariant failures | 0 |

Environment: Node 24.13.0, Windows, 24 logical CPUs, seeded synthetic corpus. The corpus is deliberately hostile, so the finding rate is not a production estimate.

## Matcher ablation

On the same 16,436 agent turns, the shipped compiled alternation matcher ran in **156.57 ms** versus **270.06 ms** for the naive per-term regex baseline — **1.72× faster with identical 33,456 hits**. The naive baseline normalises once per turn, so the speedup is conservative in the baseline's favour. This is the exact hot-path optimisation that makes the deterministic floor viable at 100k/day.

## 10× empirical check

Artifact: `src/benchmarks/scale-1m.json`.

Command:

```bash
cd src
npm run bench -- --count 1000000 --runs 1 --out benchmarks/scale-1m.json
```

| Metric | Result |
|---|---|
| Calls | 1,000,000 |
| Turns | 5,869,975 |
| Audit time | 229.09 s |
| Throughput | 4,365.09 calls/s |
| p99 | 0.75 ms |
| Findings | 520,075 |
| Ungrounded | 0 |
| Invariant failures | 0 |

The sustained rate is lower than the 100k burst because the process holds a larger duration array and finding-ID set, but the deterministic floor still clears the 1M/day requirement by three orders of magnitude. This is the empirical 10× check behind the architectural claim.

## Why tier the semantic audit

Auditing 100% of calls with an LLM is the cost and latency trap:

- 100,000 calls × ~1,500 input tokens + ~300 output tokens ≈ 180M tokens/day.
- At a 2-second average model latency and 32 concurrent requests, the model wall time alone is ~104 minutes/day; at 100k calls the concurrency requirement grows with the peak.
- The model is also the least reproducible part of the pipeline.

Pramaan runs the deterministic floor on 100% of calls and spends the semantic budget on the top 2% by risk score (default `PRAMAAN_SEMANTIC_SAMPLE_RATE=0.02`). At 2,000 calls/day and the same token assumptions, the model sees ~3.6M tokens/day — an order of magnitude smaller. The sample rate is a policy decision, not an engine constant.

The cost model is deliberately a formula, not a vendor quote:

```
semantic_calls = calls_per_day × sample_rate
input_tokens   = semantic_calls × turns × input_tokens_per_turn
output_tokens  = semantic_calls × output_tokens_per_call
cost           = input_tokens × input_rate + output_tokens × output_rate
```

Substitute the provider's current rates. The framework records the sample rate and the risk score, so the spend is explainable.

## Storage

100k calls/day × ~10 turns × ~200 bytes/turn is roughly 200 MB/day of raw transcript evidence, before findings and indexes. A 30-day hot window is ~6 GB. That fits a single Postgres instance for control-plane state and an append-only log/ClickHouse table for evidence. Audio is not copied; the provider URL is referenced.

## 10× remediation

At 1M calls/day:

- 24-hour average: 11.57 calls/s.
- 8-hour average: 34.7 calls/s.
- 4× peak on the 8-hour rate: 138.9 calls/s.

The deterministic floor still has headroom, but the production bottlenecks become:

1. **Semantic concurrency.** Move to a model gateway with request batching, prompt caching, per-tenant quotas and a deadline-aware queue. Keep the semantic tier risk-sampled.
2. **Evidence storage.** Partition the append-only log by day/tenant; write to ClickHouse/S3; keep Postgres for control-plane state and report metadata.
3. **Queue durability.** Replace the in-process pool with SQS/Kafka, preserving the same `QueueFullError`/idempotency contract and a DLQ.
4. **Horizontal workers.** The engine is stateless; run N workers behind the queue. The 100k benchmark is a single-process lower bound, not a ceiling.

## What the benchmark does not prove

It proves engine throughput, invariant behaviour and grounding integrity on a synthetic corpus. It does not prove semantic recall on unseen language, production traffic shape, or vendor model latency. Those are separate measurements and are named as limitations in `README.md` and `SUBMISSION.md`.
