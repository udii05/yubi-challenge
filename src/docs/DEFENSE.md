# Technical defense drill

This is the 20% pillar. The repo has to make the architecture easy to defend and easy to modify live.

## The three-minute flow

See `docs/DEMO.md`. The short version:

1. **Live Monitor** — threat appears on the turn; breaker arms.
2. **Control Room** — 10/10 invariants, 100% deterministic coverage, review queue.
3. **Scale Proof** — 100k trials, p50/p95/p99/p999, 95% CI, adversarial matrix.
4. **Calls → call-004 → Reports** — quote, clause, timestamp, hash chain, sign.
5. **Policies** — collections pack, outbound-sales pack, same engine.

## Questions and defensible answers

**Why not send every call to an LLM?**
Cost and latency. 100k calls/day at ~1.8k tokens each is ~180M tokens/day, and the model is the least reproducible component. Pramaan runs the deterministic floor on 100% of calls and spends the semantic budget on the top 2% by risk. The model is additive and must pass quote grounding.

**What happens when the judge fails?**
The deterministic audit still runs. The call is marked `degraded`, the engine is `heuristic`, and I4 fails closed. A judge timeout can reduce recall; it can never suppress the floor.

**How do you know a finding is real?**
I2: the quote must be a normalised substring of a single agent turn. If the model paraphrases, the finding is dropped before storage. `droppedUngrounded` is counted in the audit and the benchmark.

**How does the breaker actually stop the next dial?**
A critical finding pauses the campaign and blocks the contact in the same write. The gate reads that state before the next call. The invariant test drives active/paused/blocked scenarios and asserts `allow/deny/deny`.

**How is the evidence tamper-evident?**
Each call entry hashes `{ callId, transcriptHash, findingsHash, prevHash }`. The report hash covers the chain metadata. Removing a call or changing a transcript breaks verification. Reviewer status is deliberately outside the hash — a workflow decision is not evidence tampering.

**What is the biggest bottleneck at 10×?**
Not the deterministic floor. At 1M calls/day the 4× peak is ~139/s; the floor measured thousands/s. The bottlenecks are semantic model concurrency and evidence storage. Remediation: Kafka/SQS ingestion, partitioned Postgres/ClickHouse, model-gateway batching/caching, and horizontal workers behind the same bounded-queue contract.

**Why is the file store acceptable?**
It is the control-plane demo store, not the evidence plane. The audit evidence is append-only JSONL (`src/stores/evidence-log.ts`), and the production seam is Postgres for state + ClickHouse/S3 for evidence. The benchmark measures the engine, not the demo store.

**Why does this matter to Yubi?**
Credit infrastructure runs on evidence. A voice agent that threatens a borrower or leaks a loan amount is a conduct, regulatory and reputational event. Pramaan gives a lender — or a platform serving many lenders — a reusable policy layer, stop-the-line breaker, and auditor-verifiable report.

## Live modification drills

### 1. Add a policy term without touching the engine

Edit `src/policies/collections-in.json`, add a term to `NO_PROHIBITED_CONDUCT.config.threatTerms`, then:

```bash
cd src
npm run bench -- --runs 1 --count 10000
```

Show the config hash changes and findings change. This proves the policy compiler is data-driven, not a hardcoded rule fork.

### 2. Validate a new pack through the API

```bash
curl -X POST http://localhost:3000/api/v1/policies \
  -H "Content-Type: application/json" \
  --data-binary @policy-request.json
```

The endpoint parses, validates and compiles the pack, returning `configHash` and phase counts. A malformed pack is rejected before it can reach a call.

### 3. Swap the vertical

```bash
cd src
npm run audit -- --input data/sample/calls.jsonl --policy outbound-sales
```

Same engine, same invariants, different policy. The outbound-sales pack ships in the repo.

### 4. Tighten the latency budget

```bash
cd src
npm run bench -- --runs 3 --count 100000 --budget-ms 5
```

I10 should fail; that is the point. The benchmark is an assertion, not a dashboard. Restore the 100ms budget for the defense.

### 5. Change the semantic sample rate

The risk sampler is a parameter, not an engine rewrite. Set `PRAMAAN_SEMANTIC_SAMPLE_RATE=0.05` to spend 5% of the model budget. The deterministic floor still covers 100%.

## What to say if the constraint changes

- **"Audit 1M/day instead of 100k."** The floor is not the bottleneck; scale the queue and evidence store, keep the semantic tier sampled.
- **"Use a different voice provider."** Add an adapter; the canonical `CallEnvelope` and engine are unchanged.
- **"A new policy clause."** Add a rule to the JSON pack; no engine deployment.
- **"The LLM key is gone."** The floor still runs; the result is `degraded`, not unaudited.
- **"Prove the auditor did not miss calls."** I1 idempotency + the completeness invariant + the append-only evidence log.

## Known limits to state honestly

- The semantic tier is not calibrated on a labelled production corpus.
- The deterministic floor misses some implied threats; the adversarial suite names them.
- The 100k corpus is synthetic; it proves engine throughput, not production traffic shape.
- Citations are references to verify, not legal advice.

Naming these limits is part of the defense. Claiming perfect semantic recall is the fastest way to lose the room.
