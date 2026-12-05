# Invariants

Pramaan 2.0 treats invariants as executable claims. A claim that is not tested is a marketing sentence.

| ID | Claim | Where it runs | Failure behaviour |
|---|---|---|---|
| I1_COMPLETE | Every completed call is audited exactly once | Runtime + benchmark | Benchmark fails; ingest idempotency test fails |
| I2_GROUNDED | No finding without a verbatim single-agent-turn quote | Runtime + property test | Finding dropped before storage; invariant marked failed |
| I3_DETERMINISTIC | Same call + policy + engine → identical findings hash | Runtime + test + benchmark | Benchmark fails; merge blocked |
| I4_FAIL_CLOSED | Judge timeout/error/malformed JSON never suppresses the floor | Runtime + mocked-fetch tests | `degraded=true`, engine `heuristic`, findings still emitted |
| I5_BREAKER_ORDER | Critical finding pauses the campaign before the next dial | Suite + API path | Gate denies paused/blocked; benchmark fails |
| I6_EVIDENCE_INTEGRITY | Chain recomputes; deletion detected; reviewer status is not tampering | Runtime + report tests | Report verification fails; benchmark fails |
| I7_PII_CONTAINMENT | No raw phone/OTP/PIN in findings | Runtime + negative test | Invariant marked failed; event written |
| I8_STREAM_BATCH_EQ | Streaming findings == batch findings for every prefix | Suite + property test | Benchmark fails; live monitor is not trusted |
| I9_NO_SILENT_DROP | Queue overflow is explicit backpressure | Suite + pool test | Typed `QueueFullError`; `dropped` stays zero |
| I10_LATENCY_BUDGET | p99 deterministic audit inside the per-call budget | Benchmark | Benchmark fails if p99 > 100 ms |

## Runtime vs suite vs benchmark

- **Runtime** checks run on every audit: I1, I2, I3, I4, I6, I7.
- **Suite** checks run in `npm test`: I5, I8, I9 plus property tests for I2/I3.
- **Benchmark** checks run in `npm run bench`: I10 plus the full ten-claim matrix.

## How to run

```bash
cd src
npm test
npm run bench -- --count 100000
npm run redteam
```

The benchmark exits non-zero if any invariant fails. The control room and `/api/v1/invariants` read the latest artifact.

## Notes

- I2 is enforced twice: the scanner only emits quotes from an agent turn, and the audit re-grounds every candidate before storing it. The LLM judge gets no exemption.
- I3 excludes timestamps from the findings hash. `findingsHash` is computed from stable fields only.
- I6 deliberately excludes reviewer status. A reviewer decision is a workflow event, not evidence tampering.
- I10's budget is configurable (`--budget-ms`), but the default is deliberately far above the measured p99 so the claim is about safety, not a vanity number.
