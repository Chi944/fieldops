# groq-focused-contract-v2-2026-09-23: live after

Measured 2026-12-12T21:01:54.788Z. Three-part identity: named phase, selected source/gold hashes and configuration SHA-256 `b6915fb8461cd560744f736002d278147834951c0114e98898aafaa978783198`. Code stable during run: true.

3 complete synthetic development originals; 18 logical items; 140 field assertions. Held-out reads/model calls: 0/0.

| Document | Result | Parser ms | Extraction ms |
|---|---|---:|---:|
| industrial-1 | rejected: quota | 826 | 109034 |
| translation-2 | not_attempted: quota | 0 | not run |
| office-2 | not_attempted: quota | 0 | not run |

Complete 0/3; partial 0; rejected 1; unattempted 2. Complete means the application accepted coverage; accuracy is scored separately.

| Extraction measurement | Result |
|---|---|
| statedFieldAccuracy | 0.0% (0/138) |
| criticalFieldAccuracy | 0.0% (0/129) |
| annotatedMissingStateAccuracy | 0.0% (0/2) |
| lineItemPrecision | unavailable (0/0) |
| lineItemRecall | 0.0% (0/18) |
| annotatedReviewSignalRecall | 0.0% (0/2) |
| sourceReferenceResolvability | unavailable (0/0) |
| correctFieldLocationAgreement | unavailable (0/0) |

Returned responses 1, without usage 0; known input/output tokens 910/1178. Reserved attempt slots 2/12, estimated tokens 10297/90000. One attempt per dispatch with no automatic retry. Whole-phase estimated reservations are additionally charged to the shared UTC-day ledger; unknown usage is never refunded. Returned token totals exclude unavailable usage and are not measured billing or account-wide remaining quota.

- Development-only adaptive evidence; no held-out or general supplier-format accuracy claim.
- All complete selected documents are supplied; no cropped successful section is substituted for a quotation.
- Field metrics include partial accepted output. Rejected attempted documents earn zero credit; unattempted documents are counted separately. Zero source/precision denominators mean unavailable.
- Item alignment uses exact identifiers. Source reference resolvability and location agreement are narrower than independent semantic correctness.
- Matching and arithmetic are not remeasured by this extraction-only cohort. No model matching calls are made.
- A complete extraction status does not imply every field is correct or every review issue resolved. Inspect accuracy denominators and issues.
- Code/runtime drift during execution invalidates a paired causal comparison and is exposed explicitly.
- This executable imports no deployment client and makes no production writes. Its environment guard is defense in depth, not an audit of other simultaneously running processes.

[Machine-readable report](live-after.json). Existing public benchmark and latest reports are unchanged.

Extraction transport: `focused_fields_v2`. Chunk failure policy: `retain_valid_chunks_v1`. Retaining valid chunks measures partial availability; it does not imply complete extraction or improved model generation. Annotated matching missing states without source evidence: 0. Historical missing-state scoring is unchanged. A matching not-stated/not-applicable/ambiguous default without source evidence is not verified absence, especially after rejected sections. Inspect this diagnostic separately from accuracy.

Selected-annotation quality gate: 0/3 documents pass; 0 outputs audited. Separate selected-annotation quality gate; application complete/ready status and identifier-only row recall are insufficient. Rejected and unattempted documents do not pass and remain in the fixed quality denominators. Critical non-value states must agree without synthesizing absent containers; not_stated is absence of assertion, not verified absence. Source-linked non-value counts are separate diagnostics. No claim of unannotated semantic correctness or held-out reliability.
