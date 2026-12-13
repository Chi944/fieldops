import { createHash } from "node:crypto";
import { readFile, readdir, realpath } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compactExtractionRequest, extractQuotation, type AIResult } from "../src/lib/ai";
import { DEFAULT_MODEL, PREVIEW_MODEL, aiRequestKey } from "../src/lib/ai/groq";
import { parseDocument } from "../src/lib/processing";
import type { Quotation } from "../src/lib/domain/types";
import { PAIRED_COHORT, assertDevelopmentEnvironment } from "../eval/development-control";
import { EXTRACTION_METRICS, scoreExtraction } from "../eval/metrics";
import { auditExtractionReadiness } from "../eval/readiness";
import { fingerprint, readDevelopmentManifest, sourceFile, writeImmutableJson } from "./evaluate-development";
import { auditFocusedQuotation } from "./audit-focused-development";

const summary = process.argv.includes("--summary");
const name = "groq-evidence-v3-2026-12-13", root = process.cwd();
const directory = path.join(root, "eval/results/development", name);
const sha = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
type Receipt = { kind: string; requestKey: string; model: string; configurationHash: string; documentId: string; result: AIResult };
type Report = {
  configuration: { sha256: string; model: string; extractionTransport: string };
  pair: { selection: { id: string; sha256: string; goldSha256: string }[] };
  measurements: { id: string; retainedOutput: { path: string; sha256: string }; score: ReturnType<typeof scoreExtraction> }[];
};
async function exact(filename: string) {
  if (await realpath(filename) !== filename) throw new Error("Replay inputs cannot redirect.");
  return readFile(filename);
}
async function phase(label: "before" | "after", model: string, count: number) {
  const base = path.join(root, "eval/runs/private/development", name, "live-" + label);
  const reportBytes = await exact(path.join(directory, "live-" + label + ".json"));
  const report: Report = JSON.parse(reportBytes.toString());
  const plan = JSON.parse((await exact(path.join(base, "plan.json"))).toString());
  if (report.configuration.model !== model || report.configuration.extractionTransport !== "focused_fields_v3"
    || plan.configurationHash !== report.configuration.sha256 || JSON.stringify(plan.pair) !== JSON.stringify(report.pair)) throw new Error("Invalid phase identity.");
  const receipts = new Map<string, Receipt>(), hashes = [];
  for (const file of (await readdir(path.join(base, "outcomes"))).sort()) {
    if (!/^[a-f0-9]{64}\.(returned|rejected)\.json$/.test(file)) continue;
    const bytes = await exact(path.join(base, "outcomes", file));
    const r: Receipt = JSON.parse(bytes.toString());
    if (r.requestKey + "." + r.kind + ".json" !== file || receipts.has(r.requestKey) || r.configurationHash !== plan.configurationHash
      || model !== r.model || model !== r.result.model || r.result.finishReason !== "stop"
      || (r.kind === "rejected") !== (r.result.rejectedAt === "transport")) throw new Error("Invalid or duplicated response.");
    receipts.set(r.requestKey, r);
    hashes.push(sha(bytes));
  }
  if (receipts.size !== count) throw new Error("Expected every original response.");
  return { receipts, report, base, provenance: { report: sha(reportBytes), receipts: hashes } };
}

async function replay() {
  assertDevelopmentEnvironment(process.env);
  const main = await phase("before", DEFAULT_MODEL, 12), preview = await phase("after", PREVIEW_MODEL, 2);
  const current = () => fingerprint(root, "retain_valid_chunks_v1", summary ? "focused_fields_v5" : "focused_fields_v4", { model: DEFAULT_MODEL });
  const configuration = await current();
  const manifest = await readDevelopmentManifest(root), documents = [];
  let previewDecoded = 0;
  for (const id of PAIRED_COHORT) {
    const fixture = manifest.documents.find(row => row.id === id)!;
    const measurement = main.report.measurements.find(row => row.id === id)!;
    const expected = main.report.pair.selection.find(row => row.id === id)!;
    if (expected.sha256 !== fixture.sha256 || expected.goldSha256 !== sha(JSON.stringify(fixture))
      || !/^outputs\/[a-z0-9-]+\.json$/.test(measurement.retainedOutput.path)) throw new Error("Invalid source or gold identity.");
    const parsed = await parseDocument({ documentId: id, filename: path.basename(fixture.path), bytes: await sourceFile(root, fixture) });
    const bytes = await exact(path.join(main.base, measurement.retainedOutput.path));
    if (sha(bytes) !== measurement.retainedOutput.sha256) throw new Error("Original output changed.");
    function summarize(q: Quotation) {
      const score = scoreExtraction(fixture, q, parsed), audit = auditFocusedQuotation(q, parsed);
      if (!audit.originalSourceArrayPreserved || !audit.fieldReferences.allResolvable) throw new Error("Source preservation failed.");
      const { limitations: _notes, chargeAlignment, ...readiness } = auditExtractionReadiness(fixture, q, parsed);
      void _notes;
      return { status: q.status, scores: Object.fromEntries(EXTRACTION_METRICS.map(k => [k, score[k]])),
        readiness, alignedCharges: chargeAlignment.coverage, references: audit.fieldReferences, costGuard: audit.costGuard,
        ...(summary ? {
          openIssues: q.issues.filter(i => !i.resolved).map(i => i.code),
          reconciledCharges: q.charges.filter(c => !!c.summaryProof).length,
          linkedNotices: q.attributes.filter(a => a.key === "documentNotice").flatMap(a => a.value.sourceIds).length,
          taxExclusiveLines: q.items.filter(i => i.taxBasis === "exclusive").length,
        } : {}),
        descriptions: q.items.filter(i => i.description.state === "value").length,
        unknownScopes: q.charges.filter(c => c.appliesTo === "unknown").length,
        linkedDeliveryExclusions: q.charges.filter(c => c.kind === "shipping" && c.amount.state === "not_stated" && c.amount.sourceIds.length).length,
        unaccountedSources: q.issues.filter(i => i.message.startsWith("This target source has no extracted field")).flatMap(i => i.sourceIds).length };
    }
    const before = summarize(JSON.parse(bytes.toString()));
    for (const k of EXTRACTION_METRICS) if (JSON.stringify(before.scores[k]) !== JSON.stringify(measurement.score[k])) throw new Error("Frozen score changed.");
    const after = await extractQuotation(parsed, { extractionTransport: summary ? "focused_fields_v5" : "focused_fields_v4", chunkFailurePolicy: "retain_valid_chunks_v1", maxTransportAttempts: 1,
      request: async input => {
        const historical = { ...input, transport: "quotation-v11" as const };
        const key = aiRequestKey(historical, DEFAULT_MODEL), secondary = aiRequestKey(historical, PREVIEW_MODEL);
        const r = main.receipts.get(key), other = preview.receipts.get(secondary);
        if (!r || r.documentId !== id || input.transport !== (summary ? "quotation-v13" : "quotation-v12")) throw new Error("Request fingerprint mismatch.");
        if (other && other.documentId === id) {
          try { compactExtractionRequest(input).restore(structuredClone(other.result.data)); previewDecoded++; }
          catch { /* An invalid preview response receives no credit. */ }
          preview.receipts.delete(secondary);
        }
        const result = structuredClone(r.result);
        if (r.kind === "rejected") {
          result.data = compactExtractionRequest(input).restore(result.data);
          delete result.rejectedAt;
        }
        main.receipts.delete(key);
        return result;
      } });
    documents.push({ id, before, after: summarize(after) });
  }
  if (main.receipts.size || preview.receipts.size || (await current()).sha256 !== configuration.sha256) throw new Error("Unmatched responses or changed code.");
  const report = { mode: "offline_development_replay", providerCalls: 0, heldoutReads: 0,
    primary: main.provenance, preview: { ...preview.provenance, previewDecoded, scope: "Decoder only. No document or ranking credit." },
    configurationSha256: configuration.sha256, scriptSha256: sha(await exact(fileURLToPath(import.meta.url))), documents };
  if (process.argv.includes("--publish")) await writeImmutableJson(path.join(directory, summary ? "offline-replay-v5.json" : "offline-replay-v4.json"), report);
  console.log(JSON.stringify(report));
}
replay().catch(error => { console.error(error instanceof SyntaxError ? "Malformed response." : error instanceof Error ? error.message : "Replay failed."); process.exitCode = 1; });
