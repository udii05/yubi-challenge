# Three-minute demo

## Pre-flight

```bash
cd src
npm ci
npm run demo          # sample audit + adversarial + evidence chain
npm run dev           # console at http://localhost:3000
```

If you want the full artifact fresh:

```bash
cd src
npm run bench -- --count 100000
npm run redteam
```

## The script

**0:00 — the problem.**
“A lender runs 100,000 voice calls a day. Compliance samples 2% and hopes. Pramaan 2.0 audits 100% deterministically, spends the model budget where risk is highest, and proves ten invariants.”

**0:20 — live monitor.**
Open **Live monitor**, click **Start live call**. The call streams turn by turn. On the threat turn, the alert appears with the verbatim quote, and the breaker banner says the campaign is paused before the next dial.
“The deterministic floor is in the hot path. No model latency, no paraphrase, no fabricated quote.”

**0:50 — control room.**
Open **Control room**. Point at coverage (100%), invariant posture (10/10), throughput (5,063 calls/s, p99 0.64 ms), and the review queue.
“Every number is computed from stored data or the benchmark artifact, not typed into a slide.”

**1:20 — scale proof.**
Open **Scale proof**. Walk the latency distribution, the invariant matrix, and the adversarial table.
“100k/day is 1.16 calls/s average. The floor runs 325× the 4× peak. The benchmark exits non-zero if any invariant fails. The adversarial suite shows the known misses: one implied threat and one reported-speech false positive.”

**2:00 — evidence.**
Open **Calls → call-004**, then **Reports → Q3**. Show the quote, the turn timestamp, the chain, and the sign action.
“The finding carries the clause, the quote and the timestamp. The report hash covers the chain. A reviewer decision does not break the hash.”

**2:30 — policy portability.**
Open **Policies**. Show the collections pack and the outbound-sales pack.
“A new vertical is a JSON pack, not an engine fork. Same scanner, same invariants, same evidence.”

**2:50 — close.**
“Pramaan proved the evidence thesis and made Top 50 at the Symphony Bolna Hackathon. Pramaan 2.0 proves scale, generality and invariants. For Yubi, that is a reusable safety layer across a portfolio of voice agents.”

## Questions a judge will ask

**“Why not LLM-audit every call?”**
Cost and latency. 100k calls/day at ~1,800 tokens each is ~180M tokens/day. The model is the least reproducible part of the pipeline. The deterministic floor is 100% coverage; the semantic tier is a budgeted ceiling.

**“What about false positives?”**
Visible. The adversarial suite reports one documented false positive (reported speech) and one documented miss (implied threat). The calibration page shows precision and recall from hand labels. The semantic tier must pass quote grounding.

**“How is this different from the original Pramaan?”**
1.0 was a collections evidence app for Bolna. 2.0 is a provider-agnostic validation framework with a policy compiler, ten invariants, a 100k benchmark, streaming, a risk-tiered semantic layer, and adversarial calibration.

**“What breaks at 10×?”**
Semantic concurrency and evidence storage, not the deterministic floor. The remediation is Kafka/SQS, partitioned Postgres/ClickHouse, a model gateway, and horizontal workers behind the same bounded-queue contract.

**“What did you cut?”**
In-call model interception, a policy authoring UI, provider DND integration, PDF signing, and semantic-tier calibration. All are named in the limitations.

**“Is this legally compliant?”**
No claim. Pramaan enforces a customer-authored policy and produces evidence. Citations are references to verify, not legal advice.
