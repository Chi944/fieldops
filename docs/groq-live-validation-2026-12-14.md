# Live Groq extraction · 14 December 2026

**Production stays in parser-only mode.** GPT-OSS recovered 16 of 18 line items and the correct supplier name for each quotation. All three quotations still required review. The hosted status endpoint returned `cloud`, `parse_only` and `canExtract=false` after the run.

We ran the [frozen v3 protocol](groq-evidence-v3.md) manually at revision `8e098d0` from 00:37 to 00:52 Singapore time on 14 December. The timestamps in the reports are on 13 December UTC. Inputs were the same three synthetic development originals, 99 source records and 140 field assertions as the [previous live run](groq-live-validation-2026-12-13.md). Neither phase read held-out originals. We made no buyer corrections, prompt changes or retries during the study.

## GPT-OSS 120B

| Measure | 13 December · v2 | 14 December · v3 |
| --- | ---: | ---: |
| Complete quotations | 0/3 | 0/3 |
| Critical fields | 101/129 (78.3%) | 115/129 (89.1%) |
| Critical fields correct at expected locations | 93/129 | 109/129 |
| All stated fields | 107/138 (77.5%) | 124/138 (89.9%) |
| Item recall by identifier | 14/18 (77.8%) | 16/18 (88.9%) |
| Items with all critical values and expected locations | 8/18 | 10/18 |
| Annotated review signals detected | 0/2 | 0/2 |

The [GPT-OSS results](../eval/results/development/groq-evidence-v3-2026-12-13/live-before.md) miss both 90% targets. All 16 returned items aligned by identifier. Neither annotated missing state was classified correctly. The [task audit](../eval/results/development/groq-evidence-v3-2026-12-13/focused-task-audit-before.json) found intact original source arrays and 187/187 resolvable field references. Resolving a reference alone cannot establish that the evidence supports the claim. The isolated cost check blocked all 16 retained rows and issued no recommendation.

| Original | Validated sections | Items | Correct critical fields | Also at expected locations |
| --- | ---: | ---: | ---: | ---: |
| Industrial PDF | 3/4 | 4/6 | 29/43 | 29/43 |
| Translation text | 4/4 | 6/6 | 45/45 | 45/45 |
| Office CSV | 4/4 | 6/6 | 41/41 | 35/41 |

### What changed

- **Packages.** The previous unsupported applicability assertions did not recur. Both models cited the same record for an explicit package count and unit, but the unit excerpt was a single word inside the count phrase. The v3 decoder requires each excerpt to contain a count and packaging phrase and requires identical excerpts for the pair. The short unit excerpt failed the first check. Both models lost the first PDF section. GPT-OSS retained four lines, triggering a subtotal discrepancy. A future test should require the unit to match the unit in the same unambiguous count phrase, with negative controls for adjacent packs, prices, ranges and unrelated units. No rejected data was repaired or credited.
- **Suppliers.** The integrated GPT-OSS outputs matched all three development supplier names and cited the correct headers. These measurements include the deterministic header check.
- **Review alerts.** The CSV terms row no longer triggered a spurious price alert. Charge evidence and source coverage still needed review across the three originals. Two translation descriptions were missing even though the selected critical fields passed. Six CSV critical values missed their expected locations. The location annotations were kept fixed.

## Quota and timing

| Model | Dispatches | Responses | Known input / output tokens | Elapsed | Deliberate waits |
| --- | ---: | ---: | ---: | ---: | ---: |
| GPT-OSS 120B | 12 | 12 | 62,035 / 20,666 | 714.35 s | 659.88 s |
| Qwen 3.8 27B preview | 3 | 2 | 1,427 / 2,163 | 171.97 s | 165.10 s |

[Qwen](../eval/results/development/groq-evidence-v3-2026-12-13/live-after.md) reached three dispatches versus two previously. Its second response failed decimal validation for an attribute. The third stopped on quota. No quotation was finalized, and two files were unattempted. Usage for the failed request is unknown. The [generated comparison](../eval/results/development/groq-evidence-v3-2026-12-13/comparison.md) labels GPT-OSS “before” and Qwen “after”. Unavailable documents receive zero credit under the fixed scoring protocol. This interruption prevents a model ranking.

Local Free and Zero Data Retention confirmations passed. The two 90,000-token reservations exhausted the local daily allowance. There was no paid fallback. Provider invoices and account-wide usage were not measured. The 378 targeted tests across 43 files passed, as did both task audits. This small development study cannot establish general accuracy, isolate the effect of each code change or verify production latency. Matching and arithmetic were outside the live extraction study.
