# Quoted charge reconciliation · 14 December 2026

The [v5 replay](../eval/results/development/groq-evidence-v3-2026-12-13/offline-replay-v5.json) passed the selected extraction gate for all three development originals. **[Fresh GPT-OSS inference](groq-v5-live-2026-12-14.md) passed 0/3.** Each original lost one section. Two suppliers still need to price delivery. Independent validation is blocked and production stays parser-only.

| Measure | [v4 replay](groq-evidence-v4.md) | v5 replay |
| --- | ---: | ---: |
| Complete extractions passing selected checks | 0/3 | 3/3 |
| Blocking coverage or evidence issues | 9 | 0 |
| Critical stated fields correct at expected locations | 129/129 | 129/129 |
| Annotated stated fields correct | 138/138 | 138/138 |
| Items identified | 18/18 | 18/18 |
| References resolving to original sources in the field audit | 221/221 | 224/224 |
| Unverified scopes for priced charges | 4 | 0 |
| Explicitly excluded delivery amounts located by charge alignment | 2/2 | 2/2 |
| Missing amounts and alerts by historical array position | 0/2 | 0/2 |
| Quotes with an open delivery question | 2/3 | 2/3 |

### Why the blocks cleared

The earlier check considered each charge in isolation. It asked for both a generic metadata review and a scope confirmation even when the surrounding totals established inclusion in the quoted basket. The new check requires one contiguous summary with labelled subtotal, optional freight, explicit tax rate and amount, an explicit statement that all prices exclude tax, and a quoted or grand total. It verifies cited values, currency, line arithmetic, line sum, tax arithmetic and final addition with Decimal.js. The charge metadata must be consistent apart from absent or underspecified scope. A separate item charge, second total, conflicting wording, OCR uncertainty or discrepancy keeps the review requirement. Tax arithmetic is a cross-check only. No unstated tax rate or tax base is applied to a new scenario.

For the industrial PDF, the summary supports both freight and tax. For the translation text and office CSV it supports tax only. FieldOps records the scope as **calculated for this quoted basket**, with input paths and source links. It preserves original fields, invalidates dependent scopes after commercial edits, and retains the explicit delivery exclusions as open questions. The historical positional metric expects shipping first. The existing readiness check aligns by charge identity and location. Neither evaluator nor the gold data changed.

Three previously unclassified standalone disclosure records became verbatim document notes with original locations, including a repeated PDF notice. A disclosure with extra instructions or commercial clauses still requires review. The CSV delimiter description is informational. Unknown parser warnings block reconciliation. The rule is deliberately narrow and does not cover arbitrary summary layouts.

### Reproduction and limits

Run `npx --no-install tsx scripts/replay-evidence-v4.ts --summary` on the original Windows evaluation checkout with the ignored private responses. The script verifies original scores, source and annotation hashes, matching request identities and response counts. Compare its JSON against the published replay. The exclusive publish step has already run. On a fresh checkout use `npx --no-install vitest run tests/ai-quoted-summary.test.ts` for independent, synthetic positive and negative controls.

This adaptive offline regression uses the same 12 GPT-OSS responses from the [previous live study](groq-live-validation-2026-12-14.md). Eleven were already decoded. One re-entered the package decoder. No prompts were changed, no held-out originals read and no API calls made. Only one of two saved Qwen preview responses decoded. No Qwen quotation score is claimed. The singleton cost probe returned no price recommendations. It cannot measure competitive ranking, model variability, fresh cost, latency or broad reliability. A complete extraction can contain explicitly excluded costs.


## Fresh development study

The [v5 request capture](../eval/results/development/groq-evidence-v5-2026-12-14/offline-preflight.json) froze both configurations at revision `acee3c9`. Each has 12 requests, 99 source records and 61,929 estimated tokens. The largest reservation estimate is 5,918. The capture injected invalid responses and sent nothing. Use the original Node 24.19.0 Windows environment with its OCR assets. Before each phase check the configuration fingerprints, free-only and Zero Data Retention confirmations, and shared budget.

```powershell
node --require tsx/cjs -e "const p=require('./eval/results/development/groq-evidence-v5-2026-12-14/offline-preflight.json'); const assert=require('node:assert/strict'); assert.ok(p.configurationStableDuringRun&&p.fits&&p.models.length===2&&p.heldoutReads===0&&p.providerCalls===0); (async()=>{for(const m of p.models){const f=await require('./scripts/evaluate-development').fingerprint(process.cwd(),'retain_valid_chunks_v1','focused_fields_v5',{model:m.configuration.model});assert.equal(f.sha256,m.configuration.sha256); console.log(f.model,f.sha256)}})()"
node --require tsx/cjs -e "require('./eval/model-study-control').inspectModelStudyBudget(process.cwd()).then(console.log)"
npm run personal:check -- --ai
```

Require a full 90,000-token phase allowance and the matching local key in ignored `.env.ai.local`. No paid fallback. Keep every reservation. Do not repeat settled requests or overwrite reports. The local allowance renews at 08:00 Singapore. Provider availability is independent. Run GPT-OSS first and review the results before the preview phase.

```powershell
npm run eval:dev -- --name groq-evidence-v5-2026-12-14 --phase before --live --env-file .env.ai.local --comparison-kind model --model openai/gpt-oss-120b --chunk-failure-policy retain_valid_chunks_v1 --extraction-transport focused_fields_v5
npx --no-install tsx scripts/audit-focused-development.ts --name groq-evidence-v5-2026-12-14 --phase before
```

Run Qwen on a separate UTC day after a finalized primary phase. Two prior back-to-back studies hit provider quota. Preserve interrupted measurements and disclose missing usage.

```powershell
npm run eval:dev -- --name groq-evidence-v5-2026-12-14 --phase after --live --env-file .env.ai.local --comparison-kind model --model qwen/qwen3.8-27b --chunk-failure-policy retain_valid_chunks_v1 --extraction-transport focused_fields_v5
npx --no-install tsx scripts/audit-focused-development.ts --name groq-evidence-v5-2026-12-14 --phase after
npx --no-install tsx scripts/compare-development.ts --name groq-evidence-v5-2026-12-14
```

### Independent extraction and matching

After a clean GPT-OSS development phase and its source audit, run the following on a separate UTC day. The default benchmark still uses the legacy extractor. Only the explicit v5 option selects the same GPT-OSS transport, retention policy and single attempt per request.

```powershell
npm run eval -- --live --split heldout --release-v5 --max-new-requests 12
```

The command checks the fresh report and audit before reading the independent split. It freezes the candidate, evaluator and dataset, requires the full 12 synthetic documents and reuses validated checkpoints. Reserve 90,000 estimated tokens from the shared daily ledger per active UTC day. The additional daily cap is 12 dispatches, paced at least a minute apart. Resume the same command on a later UTC day after a request limit or provider quota stop. Preserve the ledger, freeze, rejected responses and checkpoints. Investigate uncertain dispatches without retrying them.

Session reports stay under `eval/runs/private/<runId>/sessions/<sessionId>.report.json`. Publish only reviewed aggregates and limitations. Inspect extraction readiness, evidence, unanswered terms, incorrect comparisons and precision/recall on both gold and extracted items. A completed measurement alone does not authorize deployment. Leave production off for failed gates. Keep the first measurements and never use these documents to tune extraction.

Report both the original positional scores and aligned audit. No held-out tuning. Partial or unsupported results keep AI disabled. Only GPT-OSS can be considered for the invited pilot after the [release checks](production-readiness.md#remaining-broad-release-gates) including independent validation. The [deployment guide](deployment.md) applies to both runtimes. The opt-in transport is `FIELDOPS_EXTRACTION_TRANSPORT=focused_fields_v5`. It cannot enable inference on its own.
