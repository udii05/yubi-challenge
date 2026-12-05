# Architecture

## Goal

Pramaan 2.0 is a validation framework for autonomous voice agents. It must:

- audit 100% of completed calls deterministically;
- add semantic recall without letting a model replace the floor;
- prove ten invariants, not just claim them;
- stay provider-agnostic and policy-pack driven;
- produce evidence that can be verified after the fact.

## Components

```
src/core/
  types.ts              canonical CallEnvelope, Finding, PolicyPack, InvariantResult
  text.ts               NFKC matcher, compiled alternation regex, token negation
  policy/               JSON schema, loader, compiler, implementation dispatch
  gate.ts               deterministic pre-dial evaluation
  rules/postcall.ts     deterministic post-call scanners
  judge.ts              optional semantic judge with grounding contract
  audit.ts              deterministic floor + additive judge + invariant monitor
  audit/streaming.ts    prefix auditor (live path)
  audit/risk.ts         transparent risk score and semantic sample selection
  evidence/hash.ts      canonical JSON, SHA-256, transcript/findings hashes, grounding
  evidence/report.ts    per-call chain, sign, verify
  invariants/           registry, runtime monitor, suite checks
  queue/pool.ts         bounded async pool with QueueFullError
  corpus/               seeded generator + adversarial cases

src/adapters/           Bolna, generic, JSONL
src/stores/             JSON control plane, append-only evidence log
src/cli/                generate, audit, benchmark, redteam, demo
src/app/                Next.js console and API routes
```

## Request path

1. **Ingest.** An adapter normalises a provider payload into a `CallRecord` with `CallEnvelope` fields. `toCallRecord` accepts canonical input or a tolerant generic shape.
2. **Policy compile.** `loadPolicyPack` validates a JSON pack with Zod. `compilePolicy` precompiles matchers once per pack: one alternation regex per term group, longest-first, with Unicode-aware boundaries; token-level negation; amount regex; disclosure patterns.
3. **Gate.** `evaluateGate` iterates the pack's pre-call rules. Hard failures deny; a closed window reschedules; otherwise allow.
4. **Audit.** `auditDeterministic` runs every post-call rule in the pack and grounds each finding. `auditCall` optionally runs the semantic judge, merges findings, and marks the result `hybrid` or degrades to `heuristic`.
5. **Invariant monitor.** Every audit returns six runtime invariant results. The benchmark adds breaker order, stream/batch equality, backpressure and latency.
6. **Evidence.** `buildReport` chains calls in `startedAt` order:
   `hash = SHA-256({ callId, transcriptHash, findingsHash, prevHash })`.
   `verifyReport` recomputes the chain and detects removals; reviewer status is excluded by design.
7. **Breaker.** A critical finding pauses the campaign and blocks the contact. The gate reads the paused/blocked state before the next dial.

## Data structures

- `Map<code, CompiledRule>` for O(1) rule lookup.
- One alternation `RegExp` per term group, reused across calls.
- `Token[]` with source offsets for negation distance.
- `Map<ruleCode#turnIndex, Finding>` for dedupe.
- Canonical JSON with sorted keys for stable hashes.
- Bounded `AsyncPool` with a fixed-capacity queue and typed overflow error.

## Scale seams

- **Control plane:** JSON file in the pilot; swap `src/stores/json-store.ts` for Postgres.
- **Evidence plane:** append-only JSONL in `src/stores/evidence-log.ts`; partition by day and ship to S3/ClickHouse.
- **Queue:** `AsyncPool` is an in-process contract; map it to SQS/Kafka with a durable DLQ.
- **Semantics:** the judge is a plugin; the risk sampler decides which calls spend the model budget.

## Why no model in the call path

A model in the hot path adds latency to every turn, and inline checks fast enough to sit in the audio path miss paraphrased threats. Prevention is pre-dial and deterministic; detection is post-call and streaming; in-call intervention is a human transfer. The framework's job is to verify model output, not to trust it.
