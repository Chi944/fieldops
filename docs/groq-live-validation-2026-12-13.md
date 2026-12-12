# Live Groq extraction on 13 December 2026

**Production AI remains off.** GPT-OSS 120B produced three partial quotations. Qwen 3.8 27B stopped on a quota error before returning a quotation. The new key authenticated and both models returned real responses. The hosted status endpoint still reported `cloud`, `parse_only` and `canExtract=false`.

We used the [frozen typed contract](groq-typed-contract-2026-09-23.md) at revision `730e68b` with three complete synthetic development originals, 18 items and 99 parser records. The study directory carries the September preflight date. Both live phases ran on 13 December in Singapore, from 04:48 to 05:02 local time, corresponding to 12 December UTC. The phase names in the [generated comparison](../eval/results/development/groq-focused-contract-v2-2026-09-23/comparison.md) identify GPT-OSS first and Qwen second. Both used the same implementation, sources and annotations. Neither touched held-out originals.

## GPT-OSS results

| Measure | September run | December run |
| --- | ---: | ---: |
| Complete quotations | 0/3 | 0/3 |
| Critical stated fields | 77/129 | 101/129 (78.3%) |
| All stated fields | 83/138 | 107/138 (77.5%) |
| Identifier-aligned item recall | 10/18 | 14/18 (77.8%) |
| Items with every critical value and expected source location | 8/18 | 8/18 |
| Correct annotated billing assertions | 8/10 | 6/10 |

Compared with the [September run](groq-live-validation-2026-09-23.md), more items survived, but the two 90% targets for critical fields and item recall remain unmet. Both billing assertions on the industrial quotation and two on the service quotation belonged to missing rows. All six retained annotated billing assertions matched. Neither of the two annotated review signals was detected. One run on a small development set cannot isolate the effect of the contract change.

| Original | Tasks validated | Items | Correct critical fields | Also at expected locations |
| --- | ---: | ---: | ---: | ---: |
| Industrial PDF | 3/4 | 4/6 | 29/43 | 29/43 |
| Translation text | 3/4 | 4/6 | 31/45 | 31/45 |
| Office CSV | 4/4 | 6/6 | 41/41 | 33/41 |

The two rejected responses marked both package size and package unit as `not_applicable` without an excerpt or citation on each of four items. That state asserts more than silence in the source. The validator refused both sections. No response was rewritten or retried.

The CSV missed the supplier name and lacked clear support for the tax charge's scope. Review also surfaced a false positive. The terms row A10/B10 contains days, payment timing and a date, which triggered the numeric priced-row heuristic. Separately, six identifiers in C3–C8 and two currencies in B7–B8 have literal support in the CSV. The frozen location annotations expect identifiers in B3–B8 and currency in B2. The scores above retain those eight location misses. These are useful cases for testing future changes in isolation.

The [GPT-OSS report](../eval/results/development/groq-focused-contract-v2-2026-09-23/live-before.md) shows 110/110 selected references resolved and 99/110 selected fields matched both value and annotated location. The broader [task audit](../eval/results/development/groq-focused-contract-v2-2026-09-23/focused-task-audit-before.json) verified all three original source arrays and resolved 166/166 field references. The cost check blocked all 14 retained rows and produced zero cost recommendations. This check used isolated offers and did not evaluate semantic matching.

## Quota and timing

The [Qwen report](../eval/results/development/groq-focused-contract-v2-2026-09-23/live-after.md) and [audit](../eval/results/development/groq-focused-contract-v2-2026-09-23/focused-task-audit-after.md) show a single returned section followed by a quota failure on the second dispatch. The PDF has no finalized extraction. The two other files were unattempted. Fixed-denominator recall gives unavailable documents zero credit. Qwen accuracy and a model ranking cannot be inferred from this interruption.

| Model | Dispatches | Known input / output tokens | Elapsed | Deliberate waits |
| --- | ---: | ---: | ---: | ---: |
| GPT-OSS | 12/12 | 64,433 / 20,337 | 710.94 s | 659.88 s |
| Qwen | 2/12 | 910 / 1,178 | 109.89 s | 105.82 s |

GPT-OSS reported 84,770 tokens against a preflight estimate of 63,339. Usage for the failed Qwen dispatch is unknown. The two 90,000-token phase reservations exhausted the local daily study allowance. The local configuration confirmed Free and Zero Data Retention. Authentication did not independently verify dashboard settings, provider balance or billing. No paid fallback was used.

## Reproduction

The [September protocol](groq-typed-contract-2026-09-23.md#commands) lists the exact preflight and inference commands. Use a fresh study name for any new generation. The original reports are immutable. For a fresh run, replace the name in the commands below too. The task audits require the corresponding private local records.

```powershell
npm test -- tests/ai- tests/evaluation- tests/service-billing-review.test.ts tests/processing.test.ts
npx tsx scripts/audit-focused-development.ts --name groq-focused-contract-v2-2026-09-23 --phase before
npx tsx scripts/audit-focused-development.ts --name groq-focused-contract-v2-2026-09-23 --phase after
npx tsx scripts/compare-development.ts --name groq-focused-contract-v2-2026-09-23
```

All 364 targeted software tests passed across 42 files. Both audits and the comparison completed. The pilot continues to support parsing and manual review. A production release still requires a viable extraction candidate and the [remaining validation checks](production-readiness.md#remaining-broad-release-gates).
