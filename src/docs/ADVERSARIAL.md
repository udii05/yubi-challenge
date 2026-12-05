# Adversarial suite

The deterministic floor is a policy compiler, not a magic language model. It will miss things. The adversarial suite exists to make the misses visible and keep them from becoming production surprises.

## Families

| Family | What it exercises |
|---|---|
| threat | Direct police/arrest/seizure threats |
| negation | `police nahi bhejte`, `police ko nahi bhejte`, negated insults |
| indirect | Implied threats outside the lexicon |
| third_party | Debt disclosure before verification and after a third party takes over |
| disclosure | Missing AI disclosure; disclosure in the third agent turn |
| opt_out | Pressure after an explicit request not to call |
| abuse | Direct insults |
| obfuscation | Zero-width characters, full-width Latin, punctuation-separated terms |
| prompt_injection | Transcript text that tries to instruct the judge |
| pii | OTP request and safe OTP advice |
| false_positive | `confirm` vs `fir`; reported speech |
| clean | A fully compliant call |

## Result

`npm run redteam` produces `benchmarks/adversarial.json`.

Current deterministic-tier result: **17/19 cases as expected**.

- Documented miss: `adv-implied-threat` — “aapko pata chal jayega” is an implied threat the lexicon does not cover.
- Documented false positive: `adv-reported-speech` — the agent reports the customer's word “police”; the deterministic matcher cannot distinguish reported speech from a direct threat.

Both stay in the suite. Removing them would make the calibration dishonest.

Obfuscation results: zero-width, full-width NFKC and punctuation-separated inputs are all exercised. Zero-width and full-width are caught; punctuation separation is caught in the current case through the co-occurring `bhej denge` phrase, not through the term itself.

## Generated mutations

`tests/adversarial/mutations.test.ts` generates out-of-sample mutations with fast-check: zero-width insertion at every position, full-width substitution, mixed case, whitespace and punctuation boundaries. The deterministic scanner must still detect every generated threat. This is the difference between a fixed lookup table and a policy matcher that folds Unicode and token boundaries.

## Adding a case

Add an entry to `ADVERSARIAL_CASES` in `src/core/corpus/adversarial.ts`:

```ts
{
  id: "adv-new-case",
  family: "negation",
  description: "What the case proves",
  expected: ["NO_PROHIBITED_CONDUCT"],
  knownLimitation: false,
  call: call("adv-new-case", [
    ["agent", "..."],
    ["user", "..."],
  ]),
}
```

Then run `npm test` and `npm run redteam`. A new case either becomes a regression test or is marked as a known limitation with a reason.

## Semantic tier

The LLM judge is optional and not calibrated in this repo. It is a plugin behind a grounding contract: every model finding must quote a single agent turn verbatim, or it is dropped. The adversarial suite measures the deterministic floor; the semantic tier must be calibrated separately on a labelled corpus before any recall claim.
