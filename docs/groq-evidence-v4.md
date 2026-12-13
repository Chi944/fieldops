# FieldOps evidence recovery · 14 December 2026

**Keep production in parser-only mode.** This [offline replay](../eval/results/development/groq-evidence-v3-2026-12-13/offline-replay-v4.json) uses the [14 December live study](groq-live-validation-2026-12-14.md). All three synthetic development quotations remain partial. This result cannot establish fresh inference quality or production readiness.

## Observed results

| GPT-OSS 120B | Original v3 | v4 replay |
| --- | ---: | ---: |
| Selected critical stated fields correct | 115/129 | 129/129 |
| Correct at an expected source location | 109/129 | 129/129 |
| All annotated stated fields correct | 124/138 | 138/138 |
| Items aligned by identifier | 16/18 | 18/18 |
| Items with every critical value and location | 10/18 | 18/18 |
| Descriptions present, correctness unscored | 14/18 | 18/18 |
| Source-linked missing amounts after charge alignment | 0/2 | 2/2 |
| Legacy positional missing-state and signal scores | 0/2 | 0/2 |
| References resolving to a preserved source | 187/187 | 221/221 |
| Sources flagged for no field or commercial evidence | 24 | 3 |
| Fully ready quotations | 0/3 | 0/3 |
| Rows blocked in the isolated cost check | 16/16 | 18/18 |

The original model returned tax first and omitted the excluded delivery charge. The candidate appends an unpriced shipping entry when an explicit exclusion matches the quoted total and currency. It preserves the original charge order. The legacy metric expects shipping at index zero, so its two misses remain visible. The existing independent readiness audit identifies both missing values by charge kind, currency, scope and location. No prices were invented. No buyer corrections, matching runs, held-out reads or provider calls entered this replay.

The industrial PDF recovered two lines. Its package count and contained unit came from the same explicit phrase, with different literal excerpts. The decoder requires a single unambiguous phrase in that item. Two missing service descriptions came from labelled item records. Six CSV identifiers gained corroborating references on their own rows. Exact structural cells and repeated headers no longer hide the remaining unresolved records. Original source arrays and earlier reports remain unchanged.

Four charge scopes lack explicit support across the three documents. They stay unknown, with an audited review control. The generic charge metadata warnings still require separate review. Three uncategorized disclaimer records remain visible. Nine blocking issues remain in total. The isolated cost check issued zero recommendations. Resolving a reference does not prove semantic correctness.

Only two Qwen preview responses were available from the interrupted study. One now decodes after removal of an exact duplicate minimum order text attribute. The other asserts the outer pack as its contents unit and still fails. No document or ranking credit was awarded.

## Reproduce locally

Run `npx --no-install tsx scripts/replay-evidence-v4.ts` from the original evaluation checkout with the ignored v3 private outcomes and outputs. The script checks the frozen annotations, file hashes, phase identities, original scores, receipt counts and request keys. It uses the original prompt and schema. Eleven expanded GPT-OSS responses re-enter domain validation and one rejected response re-enters the transport decoder. The replay uses an injected request function with no network fallback. Review the emitted summary against the published JSON. The exclusive `--publish` option has already run. Other checkouts can run the synthetic regression tests without private artifacts.

## Superseded development protocol

The [v5 study](groq-evidence-v5.md) replaces this planned live run. Preserve the v4 capture and use revision `fd3d620` to reproduce the historical replay.

The [v4 request capture](../eval/results/development/groq-evidence-v4-2026-12-14/offline-preflight.json) froze both configurations at revision `fd3d620`. Each has 12 requests, 99 source records and 61,929 estimated tokens. The largest reservation estimate is 5,918. The capture injected invalid responses and sent nothing. Use the original Node 24.19.0 Windows environment with its OCR assets. Before each phase check the configuration fingerprints, free-only and Zero Data Retention confirmations, and shared budget.

```powershell
node --require tsx/cjs -e "const p=require('./eval/results/development/groq-evidence-v4-2026-12-14/offline-preflight.json'); const assert=require('node:assert/strict'); assert.ok(p.configurationStableDuringRun&&p.fits&&p.models.length===2&&p.heldoutReads===0&&p.providerCalls===0); (async()=>{for(const m of p.models){const f=await require('./scripts/evaluate-development').fingerprint(process.cwd(),'retain_valid_chunks_v1','focused_fields_v4',{model:m.configuration.model});assert.equal(f.sha256,m.configuration.sha256); console.log(f.model,f.sha256)}})()"
node --require tsx/cjs -e "require('./eval/model-study-control').inspectModelStudyBudget(process.cwd()).then(console.log)"
npm run personal:check -- --ai
```

Require a full 90,000-token phase allowance and the matching local key in ignored `.env.ai.local`. No paid fallback. Keep every reservation. Do not repeat settled requests or overwrite reports. The local allowance renews at 08:00 Singapore. Provider availability is independent. Run GPT-OSS first and review the results before the preview phase.

```powershell
npm run eval:dev -- --name groq-evidence-v4-2026-12-14 --phase before --live --env-file .env.ai.local --comparison-kind model --model openai/gpt-oss-120b --chunk-failure-policy retain_valid_chunks_v1 --extraction-transport focused_fields_v4
npx --no-install tsx scripts/audit-focused-development.ts --name groq-evidence-v4-2026-12-14 --phase before
```

Run Qwen on a separate UTC day after a finalized primary phase. Two prior back-to-back studies hit provider quota. Preserve interrupted measurements and disclose missing usage.

```powershell
npm run eval:dev -- --name groq-evidence-v4-2026-12-14 --phase after --live --env-file .env.ai.local --comparison-kind model --model qwen/qwen3.8-27b --chunk-failure-policy retain_valid_chunks_v1 --extraction-transport focused_fields_v4
npx --no-install tsx scripts/audit-focused-development.ts --name groq-evidence-v4-2026-12-14 --phase after
npx --no-install tsx scripts/compare-development.ts --name groq-evidence-v4-2026-12-14
```

Report both the original positional scores and aligned audit. No held-out tuning. Partial or unsupported results keep AI disabled. Only GPT-OSS can be considered for the invited pilot after the [release checks](production-readiness.md#remaining-broad-release-gates) including independent validation. The [deployment guide](deployment.md) applies to both runtimes. The opt-in transport is `FIELDOPS_EXTRACTION_TRANSPORT=focused_fields_v4`. It cannot enable inference on its own.
