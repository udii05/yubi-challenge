# AI assistance audit log

## Tools used

- opencode with Claude Code / DeepSeek agents for implementation and review.
- Gemini-assisted review for policy and prompt wording.
- TypeScript 5.9, Next.js 15.5, React 19, Zod 3.25, Vitest 3.2, fast-check 4.11.
- Docker 29 for container verification.

The human owner reviewed every architectural claim, ran the tests and benchmark, and wrote the final submission. The log below records where AI output was wrong and what changed.

## Instance 1 — shared global regex state leak (real bug)

**What the AI generated.** The first version of `compileTerms` in `src/core/text.ts` compiled a single global alternation regex and exposed:

```ts
has(text) {
  return regex.test(normalizeForTerms(text));
}
find(text) {
  for (const match of normalizeForTerms(text).matchAll(regex)) { ... }
}
```

**Symptom.** A unit test that checked full-width obfuscation (`ｐｏｌｉｃｅ`) failed, but only when it ran after a prior positive `FIR` test. The same input passed in isolation. The failure looked like an NFKC problem, which sent the first diagnosis in the wrong direction.

**Root cause.** `RegExp.prototype.test` on a global regex advances `regex.lastIndex` after a successful match. The next `test` starts at that offset, so the leading `police` was skipped. `String.prototype.matchAll` clones the regex but the clone inherits the original `lastIndex`, so `find` had the same latent bug.

**Fix.** Reset `regex.lastIndex = 0` in both `has()` and `find()` before testing/matchAll. Added regression tests for zero-width and full-width obfuscation, plus a property test that acceptance is exactly the normalised substring relation for grounding.

**Why it matters.** This is a false-negative bug: a real threat could be skipped because a previous call had matched. It is exactly the kind of subtle state leak that a benchmark alone would not catch unless the adversarial suite included obfuscation.

## Instance 2 — “LLM-audit every call” proposal

**What the AI suggested.** Route all 100,000 daily calls through the semantic judge and keep the deterministic scanners as a fallback.

**Why it was rejected.** The cost and latency model is in `docs/SCALE.md`: ~180M tokens/day at ~1,800 tokens per call, plus model concurrency at peak. The model is also the least reproducible component. The design changed to a deterministic floor on 100% of calls and a risk-sampled semantic tier (default 2%). Quote grounding still applies to every model finding.

## Instance 3 — substring matching (`fir` inside `confirm`) — carried from the original Pramaan

**What the AI generated in the earlier project.** A plain substring search for threat terms. `fir` matched `confirm`, turning a compliant verification sentence into a critical finding.

**Fix.** Unicode-aware word-boundary matching:

```ts
new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu")
```

The regression test `adv-fir-confirm` and the `compileTerms` word-boundary test keep this fixed in 2.0.

## Instance 4 — “keep the JSON file store” at 100k/day

**What the AI suggested.** The pilot's single JSON file was sufficient because 100k calls/day is only ~1.16 calls/s.

**Why it was rejected.** The average is not the peak, and a single JSON file serialises every write behind one mutex. The design split the control plane (JSON for the demo, Postgres in production) from the evidence plane (append-only JSONL, partitioned by day, ClickHouse/S3 in production). The benchmark measures the engine, not the pilot store, and the limitation is stated explicitly.

## Verification performed

All commands run from `src/`.

- `npm ci` on a clean lockfile.
- `npm run typecheck`.
- `npm test` — 101 tests across unit, invariant, adversarial and load suites.
- `npm run build` — production Next.js build.
- `npm run bench -- --count 100000` — 100k calls, 0 invariant failures.
- `npm run redteam` — 17/19 cases as expected, 2 documented limitations.
- Docker build and one-command demo.
- Local production smoke test of every page and v1 API route.
