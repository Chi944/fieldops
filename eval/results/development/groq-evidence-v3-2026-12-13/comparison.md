# Complete quotation before/after comparison

groq-evidence-v3-2026-12-13: 3 synthetic development quotations, 18 line items and 140 field assertions. Held-out calls: zero.

| Document | Before | After |
|---|---|---|
| industrial-1 | partial | rejected: quota |
| translation-2 | partial | not_attempted: quota |
| office-2 | partial | not_attempted: quota |

| Metric | Before | After | Change (percentage points) |
|---|---|---|---:|
| statedFieldAccuracy | 89.9% (124/138) | 0.0% (0/138) | -89.9 |
| criticalFieldAccuracy | 89.1% (115/129) | 0.0% (0/129) | -89.1 |
| annotatedMissingStateAccuracy | 0.0% (0/2) | 0.0% (0/2) | 0.0 |
| lineItemPrecision | 100.0% (16/16) | unavailable (0/0) | unavailable |
| lineItemRecall | 88.9% (16/18) | 0.0% (0/18) | -88.9 |
| annotatedReviewSignalRecall | 0.0% (0/2) | 0.0% (0/2) | 0.0 |
| sourceReferenceResolvability | 100.0% (126/126) | unavailable (0/0) | unavailable |
| correctFieldLocationAgreement | 93.7% (118/126) | unavailable (0/0) | unavailable |

Complete documents: 0/3 before, 0/3 after. Partial documents: 3 / 0; unattempted: 0 / 2.

| Returned usage | Before | After |
|---|---:|---:|
| Responses | 12 | 2 |
| Responses without usage | 0 | 0 |
| Known input tokens | 62035 | 1427 |
| Known output tokens | 20666 | 2163 |
| Phase elapsed ms, including pacing | 714345 | 171965 |

Before configuration: `d9a2b9604dbee2e1841ba38fd5a87d302cd092d4bab67ea3d488e9b63cc93c70`. After: `72566475244f24e45ae31b1bc9063343106d8eec18e15e2198aade5f11df4844`. Changed files: none.

- Adaptive development comparison of the same small synthetic cohort; no held-out measurement or causal guarantee.
- Pipeline, runtime, originals, annotations and phase budgets are identical. Model and explicitly recorded reasoning profile differ. Sequential phases may occur on separate UTC days; provider conditions are not controlled.
- This version gives rejected and unattempted documents zero recall credit in the full fixed cohort. It does not rewrite or directly equate historical metrics that omitted unattempted recall denominators.
- Document acceptance, partial output and correctness are separate. Rejected attempts retain zero recall credit; unattempted documents remain explicit.
- Precision/source denominators depend on returned output; unavailable denominators have no numeric improvement score.
- Elapsed time includes deliberate quota pacing and cannot establish production latency. Usage totals exclude unavailable response usage; no provider invoice is measured.
- The separate interrupted harness preflight is excluded from both phases and their metrics.

[Before](live-before.json) · [After](live-after.json) · [Comparison JSON](comparison.json).

Chunk failure policy: before `retain_valid_chunks_v1`, after `retain_valid_chunks_v1`. Any gain from retaining validated chunks is partial availability, not complete interpretation or better model generation. Matching missing states without source evidence: before 0, after 0. Unsourced defaults are not verified absence; historical scoring remains unchanged.
