import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { accountedDevelopmentTokens, requestReservation, type DevelopmentEvent } from "../eval/development-control";
import { acquireModelStudyBudget } from "../eval/model-study-control";
import { AIInterpretationError, aiRequestKey, DEFAULT_MODEL, type AIRequestFunction } from "../src/lib/ai/groq";
import { assertFocusedAuditReport } from "./audit-focused-development";
import { fingerprint, loadDevelopmentEnvironment } from "./evaluate-development";

const study = "groq-evidence-v5-2026-12-14";
const sha = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");
const day = () => new Date().toISOString().slice(0, 10);
const stop = (reason: string): never => { throw Object.assign(new Error(reason), { code: "ai_unavailable" }); };

export async function releaseIdentity(root: string) {
  const directory = path.join(root, "eval/results/development", study);
  const reportBytes = await readFile(path.join(directory, "live-before.json")).catch(error => {
    if (error.code === "ENOENT") throw new Error("A fresh finalized GPT-OSS v5 development report is required before independent validation.");
    throw error;
  });
  const report: unknown = JSON.parse(reportBytes.toString());
  assertFocusedAuditReport(report, study, "before");
  const audit = JSON.parse(await readFile(path.join(directory, "focused-task-audit-before.json"), "utf8"));
  const identity = await fingerprint(root, "retain_valid_chunks_v1", "focused_fields_v5", { model: DEFAULT_MODEL });
  const preflight = JSON.parse(await readFile(path.join(directory, "offline-preflight.json"), "utf8"));
  if (report.configuration.model !== DEFAULT_MODEL || report.configuration.extractionTransport !== "focused_fields_v5" || identity.sha256 !== report.configuration.sha256 || !preflight.models.some((m: { configuration: { sha256: string } }) => m.configuration.sha256 === identity.sha256)
    || audit.auditCodeSha256 !== sha(await readFile(path.join(root, "scripts/audit-focused-development.ts")))
    || audit.reportSha256 !== sha(reportBytes) || audit.configurationHash !== identity.sha256 || audit.documents.length !== 3
    || report.measurements.some(m => m.status !== "complete" || !m.readiness?.passesSelectedAnnotationGate)
    || audit.documents.some((d: { id: string; status: string; rejectedTasks: number; taskCountsAgree: boolean; originalSourceArrayPreserved: boolean;
      plannedTasks: number; freshJournal: { returnedResponses: number; dispatchReservations: number; rejectionEvents: number };
      fieldReferences: { allResolvable: boolean; statedFieldsWithoutReferences: number } }, index: number) =>
      d.id !== report.measurements[index].id || d.status !== "complete" || d.rejectedTasks !== 0 || !d.taskCountsAgree
      || !(d.plannedTasks > 0) || d.freshJournal.returnedResponses !== d.plannedTasks || d.freshJournal.dispatchReservations !== d.plannedTasks
      || d.freshJournal.rejectionEvents !== 0 || !d.originalSourceArrayPreserved || !d.fieldReferences.allResolvable || d.fieldReferences.statedFieldsWithoutReferences !== 0)) {
    throw new Error("Frozen GPT-OSS development extraction and source audit must both pass before independent validation.");
  }
  await loadDevelopmentEnvironment(root, ".env.ai.local", DEFAULT_MODEL);
  const files = ["scripts/evaluate.ts", "scripts/release-validation.ts", "scripts/audit-focused-development.ts", "eval/live-control.ts", "eval/metrics.ts", "eval/readiness.ts"];
  const dependencies = await Promise.all(files.map(async f => sha(await readFile(path.join(root, f)))));
  return sha(JSON.stringify({ candidate: identity.sha256, development: sha(reportBytes), dependencies }));
}

// One exclusive daily reservation for the complete, resumable held-out split.
// Stable keys prevent redispatch after an uncertain interruption or rejection.
export async function releaseBudget(root: string, configurationHash: string, provider: AIRequestFunction) {
  const name = "release-v5-" + configurationHash.slice(0, 16);
  const dir = path.join(root, "eval/runs/private/development", name, "live-before");
  const file = path.join(dir, "usage.jsonl");
  const allowance = await acquireModelStudyBudget({ root, name, configurationHash, phase: "before", allocationTokens: 90000 });
  try {
    await mkdir(dir, { recursive: true });
    const raw = await readFile(file, "utf8").catch(error => {
      if (error.code !== "ENOENT") throw error;
      return "";
    });
    const events = raw.split("\n").filter(Boolean).map(line => JSON.parse(line) as DevelopmentEvent);
    const record = async (event: DevelopmentEvent) => {
      const annotated = await allowance.annotate(event);
      await appendFile(file, JSON.stringify(annotated) + "\n", { flush: true });
      events.push(annotated);
    };
    const request: AIRequestFunction = async (input, context) => {
      const key = aiRequestKey(input, DEFAULT_MODEL);
      const prior = events.filter(e => e.requestKey?.startsWith(key + "-")).at(-1);
      if (prior && !(prior.kind === "failure" && prior.code === "quota" && prior.at.slice(0, 10) < day())) return stop("Duplicate or interrupted validation request.");
      const reservation = requestReservation(input, 1);
      const today = events.filter(e => e.at.slice(0, 10) === day());
      if (today.filter(e => e.kind === "reservation").length >= 12) return stop("Daily validation request limit reached.");
      if (reservation.reservedTokens > 7500 || accountedDevelopmentTokens(today) + reservation.reservedTokens > 90000) return stop("Validation allowance unavailable.");
      const last = allowance.lastActivity();
      const wait = last ? 60000 - (Date.now() - Date.parse(last)) : 0;
      if (!Number.isFinite(wait) || wait > 60000) return stop("Invalid validation clock.");
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
      if (day() !== allowance.admission.utcDay) return stop("Resume in the next UTC window.");
      const requestKey = key + "-" + day();
      await record({ kind: "reservation", at: new Date().toISOString(), requestKey, ...reservation });
      try {
        const result = await provider(input, context);
        await record({ kind: "response", at: new Date().toISOString(), requestKey, inputTokens: result.inputTokens, outputTokens: result.outputTokens, usageAvailable: result.usageAvailable });
        return result;
      } catch (error) {
        if (error instanceof AIInterpretationError && !error.usage.cached) {
          const { inputTokens, outputTokens, usageAvailable } = error.usage;
          await record({ kind: "response", at: new Date().toISOString(), requestKey, inputTokens, outputTokens, usageAvailable });
        }
        await record({ kind: "failure", at: new Date().toISOString(), requestKey, code: (error as { code?: string }).code === "quota" ? "quota" : "failed" });
        throw error;
      }
    };
    return { request, close: allowance.close };
  } catch (error) { await allowance.close(); throw error; }
}
