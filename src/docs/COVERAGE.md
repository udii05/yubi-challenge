# Test coverage

Command:

```bash
cd src
npm run test:coverage
```

Scope: `core/**` and `adapters/**` — the audit engine, policy compiler, invariants, evidence chain, queue and provider adapters. The Next.js UI and CLI entrypoints are exercised separately by the build, smoke test and one-command demo.

Latest local run:

| Metric | Result | Gate |
|---|---:|---:|
| Statements | 92.51% | 90% |
| Lines | 92.51% | 90% |
| Functions | 94.44% | 90% |
| Branches | 79.73% | 78% |

The gates live in `src/vitest.config.ts`; CI runs `npm run test:coverage` so a coverage regression fails the build. The generated `coverage/` directory is ignored; the summary is reproducible from the command above.

## Why this scope

The four evaluation pillars care about the audit engine and its safety behaviour. UI rendering is covered by the production build and the page smoke checks; CLI entrypoints are thin wrappers over the tested core. The engine is where a grounding, determinism or breaker regression would actually hurt.
