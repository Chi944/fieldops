# FieldOps extraction follow-up · 13 December 2026

**[Live study completed on 14 December](groq-live-validation-2026-12-14.md).** Both phases are finalized. Keep the original study name reserved. Production remains parser-only. The [earlier live run](groq-live-validation-2026-12-13.md) returned 0/3 complete GPT-OSS quotations, 101/129 critical fields, 14/18 expected line items and one quota-interrupted Qwen run. This follow-up preserves the original measurements and annotations.

## Changes and offline checks

| Failure | Candidate behavior | Evidence so far |
| --- | --- | --- |
| Two rejected sections with four line items | Both package fields require arrays. An empty array means the quotation is silent. A nonempty assertion needs an excerpt and source IDs. Applicability requires explicit packaging wording. Counts and units must agree with the same contents. | Schema and decoder tests reject unsupported N/A, prices, ranges and order quantities. The four missing items still need fresh generation. |
| Two missing names and one shortened name | Check explicit issuer labels or a leading name immediately above a numbered quotation with a date or currency. Multiline spreadsheet headers must use one cell. Restore a shortened prefix only when its complete literal excerpt and source ID agree. Conflicts need review. | A read-only check verified the retained output hashes, then applied the header helper to in-memory copies. Exact supplier names went from 0/3 to 3/3 on these inputs. References resolve to PDF page 1, text offset 0 and CSV B2. |
| One false priced-row alert | Ignore labeled dates and deadlines for the weak numeric heuristic while retaining evidence, mixed rows, rates and numeric columns. | The retained CSV A10/B10 now tests false. Synthetic mixed-price rows still test true. Uninterpreted terms can still raise coverage issues. |

The local checks are deliberately narrow. Letterheads and packaging patterns are English heuristics. A recipient or project may be indistinguishable from an issuer on an unfamiliar layout. Review the originals. No historic response was modified, scored again as new inference or accepted after rejection. The known tax-scope ambiguity and eight mismatched CSV location annotations remain visible. No matching rule was relaxed.

The [immutable preflight](../eval/results/development/groq-evidence-v3-2026-12-13/offline-preflight.json) captured 12 requests per model, 99 target records (40 PDF, 32 text, 27 CSV), 18 expected items and an estimated 61,929 tokens per model. Largest estimate 5,918. Invalid injected responses exercised every request with zero provider calls and zero held-out reads. Estimates do not establish provider acceptance or cost. This run includes dependency changes as well as the extraction changes, so a new live result cannot isolate the effect of any single change.

Local checks passed on Node 24.19.0 with 614/614 tests across 72 files including Docker PostgreSQL, 10/10 isolated browser tests, type checking, lint, production build and both npm audits. The build trace check found no local private paths across 28 manifests after excluding runtime storage. Provider responses and hosted OAuth were outside those tests.

## Running the frozen study

From the repository root use the same Windows environment, OCR data and Node version. The capture command below has **already run**. Use a fresh name only for a separate experiment. Never replace the existing preflight.

```powershell
npx --no-install tsx scripts/preflight-development.ts --name groq-evidence-v3-2026-12-13 --extraction-transport focused_fields_v3 --comparison-kind model
```

On 12 December UTC the shared local ledger had committed all 180,000 tokens. The first new local window opens at 08:00 Singapore on 13 December. Groq may have a different reset. Check the current allowance before each phase. Require a full 90,000-token allocation, valid Free and inference ZDR confirmations, no paid fallback and matching fingerprints. Do not print credentials or pass secrets on the command line.

```powershell
node --require tsx/cjs -e "const p=require('./eval/results/development/groq-evidence-v3-2026-12-13/offline-preflight.json');const assert=require('node:assert/strict');assert.ok(p.configurationStableDuringRun&&p.fits&&p.models.length===2&&p.heldoutReads===0&&p.providerCalls===0); (async()=>{for(const m of p.models){const c=m.configuration;const f=await require('./scripts/evaluate-development').fingerprint(process.cwd(),'retain_valid_chunks_v1','focused_fields_v3',{model:c.model});assert.equal(f.sha256,c.sha256);console.log(c.model,c.sha256,m.documents.map(d=>[d.id,d.parserComplete,d.capturedRequests.reduce((a,r)=>a+r.targetSourceCount,0)]))}})()"
node --require tsx/cjs -e "require('./eval/model-study-control').inspectModelStudyBudget(process.cwd()).then(console.log)"
npm run personal:check -- --ai
```

Only run an unsettled phase. Each phase has one attempt per request and deliberate spacing. Do not clear reservations, switch keys to bypass limits or retry settled rejections. Preserve incomplete outcomes if quota interrupts a run. If a fresh day is required for an unstarted phase, wait for admission. Follow the existing controller for interrupted runs.

```powershell
npm run eval:dev -- --name groq-evidence-v3-2026-12-13 --phase before --live --env-file .env.ai.local --comparison-kind model --model openai/gpt-oss-120b --chunk-failure-policy retain_valid_chunks_v1 --extraction-transport focused_fields_v3
npx --no-install tsx scripts/audit-focused-development.ts --name groq-evidence-v3-2026-12-13 --phase before
```

After checking the allowance again, run the development-only preview comparison.

```powershell
npm run eval:dev -- --name groq-evidence-v3-2026-12-13 --phase after --live --env-file .env.ai.local --comparison-kind model --model qwen/qwen3.8-27b --chunk-failure-policy retain_valid_chunks_v1 --extraction-transport focused_fields_v3
npx --no-install tsx scripts/audit-focused-development.ts --name groq-evidence-v3-2026-12-13 --phase after
npx --no-install tsx scripts/compare-development.ts --name groq-evidence-v3-2026-12-13
```

## Release decision

Phase labels identify models. Compare each with its own previous December measurements. Record coverage, failures, critical values, expected locations, items, review signals, blocked comparisons, usage, latency and quota gaps. Publish sanitized reports only. Treat unavailable usage as unknown. Never use held-out data for prompt selection.

A successful command alone cannot authorize deployment. Check for complete documents, supported values and references, correct suppliers, item recovery, preserved review signals and safe comparison behavior. Partial, quota-limited or unsupported results leave production in `parse_only`. Meet the [release checks](production-readiness.md#remaining-broad-release-gates), including independent frozen evaluation and free-only privacy checks. Qwen preview is ineligible for production.

Only after all checks pass, follow the [deployment guide](deployment.md) for the invited pilot. Deploy the matching Trigger worker. Select `FIELDOPS_EXTRACTION_TRANSPORT=focused_fields_v3` and `GROQ_MODEL=openai/gpt-oss-120b` in both runtimes, configure the confirmed server-only settings and switch processing to AI. The transport flag alone cannot enable inference. Existing parser-only jobs retain their mode. Verify the hosted status, invited synthetic workflow and denied anonymous access. Restore parser-only processing and verify that state immediately if smoke checks fail.
