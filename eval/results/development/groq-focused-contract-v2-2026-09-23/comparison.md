# Complete quotation before/after comparison

groq-focused-contract-v2-2026-09-23: 3 synthetic development quotations, 18 line items and 140 field assertions. Held-out calls: zero.

| Document | Before | After |
|---|---|---|
| industrial-1 | partial | rejected: quota |
| translation-2 | partial | not_attempted: quota |
| office-2 | partial | not_attempted: quota |

| Metric | Before | After | Change (percentage points) |
|---|---|---|---:|
| statedFieldAccuracy | 77.5% (107/138) | 0.0% (0/138) | -77.5 |
| criticalFieldAccuracy | 78.3% (101/129) | 0.0% (0/129) | -78.3 |
| annotatedMissingStateAccuracy | 0.0% (0/2) | 0.0% (0/2) | 0.0 |
| lineItemPrecision | 100.0% (14/14) | unavailable (0/0) | unavailable |
| lineItemRecall | 77.8% (14/18) | 0.0% (0/18) | -77.8 |
| annotatedReviewSignalRecall | 0.0% (0/2) | 0.0% (0/2) | 0.0 |
| sourceReferenceResolvability | 100.0% (110/110) | unavailable (0/0) | unavailable |
| correctFieldLocationAgreement | 90.0% (99/110) | unavailable (0/0) | unavailable |

Complete documents: 0/3 before, 0/3 after. Partial documents: 3 / 0; unattempted: 0 / 2.

| Returned usage | Before | After |
|---|---:|---:|
| Responses | 12 | 1 |
| Responses without usage | 0 | 0 |
| Known input tokens | 64433 | 910 |
| Known output tokens | 20337 | 1178 |
| Phase elapsed ms, including pacing | 710944 | 109889 |

Before configuration: `6bd525798774f45fd1717868892ea68f48630afc071367c7caa417f0d36013ad`. After: `b6915fb8461cd560744f736002d278147834951c0114e98898aafaa978783198`. Changed files: none.

- Adaptive development comparison of the same small synthetic cohort; no held-out measurement or causal guarantee.
- Pipeline, runtime, originals, annotations and phase budgets are identical. Model and explicitly recorded reasoning profile differ. Sequential phases may occur on separate UTC days; provider conditions are not controlled.
- This version gives rejected and unattempted documents zero recall credit in the full fixed cohort. It does not rewrite or directly equate historical metrics that omitted unattempted recall denominators.
- Document acceptance, partial output and correctness are separate. Rejected attempts retain zero recall credit; unattempted documents remain explicit.
- Precision/source denominators depend on returned output; unavailable denominators have no numeric improvement score.
- Elapsed time includes deliberate quota pacing and cannot establish production latency. Usage totals exclude unavailable response usage; no provider invoice is measured.
- The separate interrupted harness preflight is excluded from both phases and their metrics.

[Before](live-before.json) · [After](live-after.json) · [Comparison JSON](comparison.json).

Chunk failure policy: before `retain_valid_chunks_v1`, after `retain_valid_chunks_v1`. Any gain from retaining validated chunks is partial availability, not complete interpretation or better model generation. Matching missing states without source evidence: before 0, after 0. Unsourced defaults are not verified absence; historical scoring remains unchanged.
