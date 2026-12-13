import { createHash } from "node:crypto";
import { extractionWireSchemaForTargets, expandExtraction } from "./transport";
import { typedExtractionWireSchemaForTargets, expandTypedExtraction } from "./typed-transport";
import { partitionedExtractionWireSchemaForTargets, expandPartitionedExtraction } from "./partitioned-transport";
import { factExtractionWireSchemaForTargets, expandFactExtraction, factProviderSchema } from "./fact-transport";
import { focusedExtractionWireSchema, focusedProviderSchema, expandFocusedExtraction } from "./focused-transport";
import { focusedContractWireSchema, expandFocusedContract } from "./focused-contract";
import { typedProviderSchema } from "./provider-schema";
import { providerSchemaDiagnostic, ProviderSchemaError } from "./provider-error";
import { strictSchema } from "./schema";
import { AIUnavailableError, ProcessingError, bounded, checkCancelled, type ProcessingErrorCode, type ProgressOptions } from "../processing/errors";

export type ChunkFailurePolicy = "reject_document" | "retain_valid_chunks_v1";
export type ExtractionTransport = "legacy_v5" | "typed_fields_v1" | "typed_fields_v2" | "fact_ledger_v1" | "focused_fields_v1" | "focused_fields_v2" | "focused_fields_v3" | "focused_fields_v4" | "focused_fields_v5";
export interface AIRequest { purpose: "extraction" | "matching" | "explanation"; schema: Record<string, unknown>; system: string; user: string; maxOutputTokens: number; transport?: "quotation-v4" | "quotation-v5" | "quotation-v6" | "quotation-v7" | "quotation-v8" | "quotation-v9" | "quotation-v10" | "quotation-v11" | "quotation-v12" | "quotation-v13"; chunkFailurePolicy?: ChunkFailurePolicy; }
export interface AIResult { data: unknown; model: string; inputTokens: number; outputTokens: number; elapsedMs: number; costUsd: string | null; finishReason?: string; usageAvailable?: boolean; contentCharacters?: number; reasoningCharacters?: number; rejectedAt?: "transport"; providerError?: { code: string; message: string | null }; }
export type AIRequestFunction = (request: AIRequest, options?: { signal?: AbortSignal }) => Promise<AIResult>;
export interface AICheckpoint {
  get(key: string): Promise<AIResult | null>;
  set(key: string, value: AIResult): Promise<void>;
  /** Optional private rejection journal. Never expose result.data in application logs. */
  reject?(key: string, result: AIResult, errorCode: ProcessingErrorCode, context?: { cached: boolean }): Promise<void>;
}
export interface AIOptions extends ProgressOptions { request?: AIRequestFunction; checkpoint?: AICheckpoint; extractionVersion?: number; chunkFailurePolicy?: ChunkFailurePolicy; extractionTransport?: ExtractionTransport; allowPreviewModel?: boolean; maxTransportAttempts?: 1 | 2; }
export const DEFAULT_MODEL = "openai/gpt-oss-120b";
export const PREVIEW_MODEL = "qwen/qwen3.8-27b";
export const PROMPT_VERSION = "fieldops-extraction-6";
const MODELS = new Set([DEFAULT_MODEL, "openai/gpt-oss-20b"]);
type ModelOptions = Pick<AIOptions, "allowPreviewModel">;
export function groqModelProfile(model: string): { version: string; reasoning_effort: "low" | "none"; reasoning_format?: "hidden" } {
  if (MODELS.has(model)) return { version: "gpt-oss-low-v1", reasoning_effort: "low" };
  if (model === PREVIEW_MODEL) return { version: "qwen3.8-none-hidden-v1", reasoning_effort: "none", reasoning_format: "hidden" };
  throw new AIUnavailableError("The configured model has no supported request profile.");
}
function previewModelReason(model: string, options: ModelOptions): string | null {
  if (model !== PREVIEW_MODEL) return null;
  if (options.allowPreviewModel !== true) return "The Qwen preview model requires an explicit local development opt-in. The application default remains GPT-OSS.";
  const cloudOrOverride = Object.keys(process.env).some(key => process.env[key] && (/^(?:NEON_|TRIGGER_|VERCEL|AWS_|SUPABASE_|NEXT_PUBLIC_SUPABASE_)/.test(key) || ["DATABASE_URL", "FIELDOPS_DATABASE_URL", "NODE_OPTIONS", "NODE_PRELOAD", "GROQ_BASE_URL"].includes(key)));
  if (process.env.NODE_ENV === "production" || cloudOrOverride) return "The Qwen preview model is restricted to a clean local development process without cloud, production, endpoint override or Node preload configuration.";
  return null;
}
// One request at a time. Provider quota remains authoritative across deployed workers.
let pending: Promise<unknown> = Promise.resolve();
let quotaWindow = 0; let windowReservation = 0; let dailyDate = ""; let dailyReservation = 0;
export function liveAIConfiguration(options: ModelOptions = {}): { ready: boolean; model: string; reason: string | null } {
  const model = process.env.GROQ_MODEL || DEFAULT_MODEL;
  if (process.env.FIELDOPS_PROCESSING_MODE !== "ai") return { ready: false, model, reason: "AI interpretation is disabled. Set FIELDOPS_PROCESSING_MODE=ai only when intentionally enabling the configured free integration." };
  if (!process.env.GROQ_API_KEY) return { ready: false, model, reason: "GROQ_API_KEY is missing. Demo fixtures are available; live extraction has not run." };
  if (process.env.GROQ_FREE_TIER_CONFIRMED !== "true") return { ready: false, model, reason: "Confirm the Groq account is on its Free Plan with GROQ_FREE_TIER_CONFIRMED=true. Paid accounts and paid fallback are not supported." };
  if (process.env.GROQ_ZDR_CONFIRMED !== "true") return { ready: false, model, reason: "Enable Zero Data Retention in Groq Data Controls, then set GROQ_ZDR_CONFIRMED=true before uploading private documents." };
  const previewReason = previewModelReason(model, options);
  if (previewReason) return { ready: false, model, reason: previewReason };
  if (!MODELS.has(model) && model !== PREVIEW_MODEL) return { ready: false, model, reason: "GROQ_MODEL must be an explicitly supported free-tier structured-output model: openai/gpt-oss-120b or openai/gpt-oss-20b. Qwen preview is available only through explicit local development opt-in." };
  return { ready: true, model, reason: null };
}
export function requireLiveAI(options: ModelOptions = {}): void { const configuration = liveAIConfiguration(options); if (!configuration.ready) throw new AIUnavailableError(configuration.reason ?? undefined); }

class RejectedResponse extends ProcessingError {
  readonly result: AIResult;
  constructor(message: string, result: AIResult, retryable = false, code: ProcessingErrorCode = "invalid_output") { super(code, message, retryable); this.result = { ...result, rejectedAt: "transport" }; }
}

export type RejectedAIUsage = Pick<AIResult, "inputTokens" | "outputTokens" | "elapsedMs" | "costUsd" | "usageAvailable"> & { cached: boolean };
/** Only response validation emits this marker; repository failures remain operational.
 * No response data, quotation text or source identifiers escape in its metadata. */
export class AIInterpretationError extends ProcessingError {
  readonly usage: RejectedAIUsage;
  constructor(error: ProcessingError, result: AIResult, cached: boolean) {
    super(error.code, error.message, error.retryable, error.retryAfterMs);
    this.usage = { inputTokens: result.inputTokens, outputTokens: result.outputTokens, elapsedMs: result.elapsedMs, costUsd: result.costUsd, usageAvailable: result.usageAvailable === true, cached };
  }
}
function interpretationFailure(error: unknown, result: AIResult, cached: boolean): unknown {
  return error instanceof ProcessingError && ["invalid_output", "invalid_evidence"].includes(error.code) ? new AIInterpretationError(error, result, cached) : error;
}

/** Shared with the development outcome journal; identical requests keep their historical keys. */
export function aiRequestKey(request: AIRequest, model = process.env.GROQ_MODEL || DEFAULT_MODEL): string {
  return createHash("sha256").update(JSON.stringify({ version: PROMPT_VERSION, model, request, ...(model === PREVIEW_MODEL ? { modelProfile: groqModelProfile(model).version } : {}) })).digest("hex");
}

export async function requestAI<T = AIResult>(request: AIRequest, options: AIOptions = {}, validate?: (result: AIResult) => T | Promise<T>): Promise<T> {
  checkCancelled(options.signal);
  const model = process.env.GROQ_MODEL || DEFAULT_MODEL;
  const previewReason = previewModelReason(model, options);
  if (previewReason) throw new AIUnavailableError(previewReason);
  // Historical GPT-OSS checkpoint keys stay byte-for-byte unchanged. Preview
  // results are bound to their explicit, model-specific reasoning profile.
  const key = aiRequestKey(request, model);
  // Raw transport requests are never successful checkpoints. Domain callers must
  // validate schema, evidence and integration before an answer becomes resumable.
  const checkpoint = validate ? options.checkpoint : undefined;
  const reject = async (result: AIResult, error: unknown, cached: boolean) => {
    const errorCode = error instanceof ProcessingError ? error.code : "invalid_output";
    await options.checkpoint?.reject?.(key, result, errorCode, { cached });
    console.info(JSON.stringify({ event: "ai_response_rejected", requestKey: key, purpose: request.purpose, errorCode, cached }));
  };
  const previous = await checkpoint?.get(key);
  checkCancelled(options.signal);
  if (previous && validate) {
    try { return await validate(previous); }
    catch (error) {
      checkCancelled(options.signal);
      await reject(previous, error, true);
      // An old raw-response checkpoint may be invalid. Report it and bypass it;
      // a fresh response below still gets only one validation attempt per call.
    }
  }
  let result: AIResult;
  try { result = options.request ? await options.request(request, { signal: options.signal }) : await enqueue(() => requestGroq(request, options)); }
  catch (error) {
    if (error instanceof RejectedResponse) {
      await reject(error.result, error, false);
      // Keep private response contents inside the rejection hook, not the public error.
      throw interpretationFailure(new ProcessingError(error.code, error.message, error.retryable), error.result, false);
    }
    throw error;
  }
  checkCancelled(options.signal);
  let value: T;
  try { value = validate ? await validate(result) : result as T; }
  catch (error) { await reject(result, error, false); throw interpretationFailure(error, result, false); }
  checkCancelled(options.signal);
  await checkpoint?.set(key, result);
  return value;
}

async function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = pending.then(operation, operation); pending = result.catch(() => {}); return result;
}

/** Short transport aliases reduce repeated citation tokens; stored IDs stay parser-owned. */
export function compactExtractionRequest(request: AIRequest): { request: AIRequest; restore(data: unknown): unknown } {
  if (request.purpose !== "extraction") return { request, restore: data => data };
  let body: { task?: "document" | "items"; sources?: { id: string; [key: string]: unknown }[]; context?: { id: string; [key: string]: unknown }[] };
  try { body = JSON.parse(request.user); } catch { return { request, restore: data => data }; }
  if (!Array.isArray(body.sources)) return { request, restore: data => data };
  const targets = body.sources, context = body.context ?? [];
  const all = [...targets, ...context];
  const original = new Map(all.map((source, index) => [`s${index}`, source.id]));
  const aliases = new Map(all.map((source, index) => [source.id, `s${index}`]));
  const user = JSON.stringify({ ...body, sources: targets.map(source => ({ ...source, id: aliases.get(source.id) })), ...(body.context ? { context: context.map(source => ({ ...source, id: aliases.get(source.id) })) } : {}) });
  function identifier(value: unknown): string {
    if (typeof value !== "string" || !original.has(value)) throw new Error("Unknown evidence alias");
    return original.get(value)!;
  }
  function restore(data: unknown): unknown {
    if (Array.isArray(data)) return data.map(restore);
    if (!data || typeof data !== "object") return data;
    return Object.fromEntries(Object.entries(data).map(([key, value]) => {
      if (key === "sourceIds") return [key, Array.isArray(value) ? value.map(identifier) : value];
      if (key === "sourceId" || key === "itemSourceId") return [key, value === null ? null : identifier(value)];
      return [key, restore(value)];
    }));
  }
  const typedTransport = request.transport === "quotation-v6";
  const partitionedTransport = request.transport === "quotation-v7";
  const factTransport = request.transport === "quotation-v8";
  const recover = request.transport === "quotation-v12" || request.transport === "quotation-v13";
  const evidenceOnly = request.transport === "quotation-v11" || recover;
  const focusedContract = request.transport === "quotation-v10" || evidenceOnly;
  const focusedTransport = request.transport === "quotation-v9" || focusedContract;
  if (focusedTransport && body.task !== "items" && body.task !== "document") throw new ProcessingError("invalid_output", "The focused extraction task kind is missing or invalid.");
  const kind = body.task ?? "document";
  const slotMap = new Map<string, string[]>();
  if (focusedTransport) for (const source of targets) {
    if (typeof source.slot === "string") slotMap.set(source.slot, [...(slotMap.get(source.slot) ?? []), source.id]);
  }
  const slots = [...slotMap].map(([id, sourceIds]) => ({ id, sourceIds }));
  const structuralHeaderIds = targets.filter(source => source.structuralHeader === true).map(source => source.id);
  const quotationTransport = request.transport === "quotation-v4" || request.transport === "quotation-v5";
  const schema = focusedTransport ? focusedProviderSchema((focusedContract ? focusedContractWireSchema : focusedExtractionWireSchema)(kind, slots.map(slot => slot.id), all.map(source => aliases.get(source.id)!), evidenceOnly)) : factTransport ? factProviderSchema(factExtractionWireSchemaForTargets(targets.map(source => aliases.get(source.id)!), all.map(source => aliases.get(source.id)!))) : partitionedTransport ? typedProviderSchema(partitionedExtractionWireSchemaForTargets(targets.map(source => aliases.get(source.id)!), all.map(source => aliases.get(source.id)!))) : typedTransport ? typedProviderSchema(typedExtractionWireSchemaForTargets(targets.map(source => aliases.get(source.id)!), all.map(source => aliases.get(source.id)!))) : quotationTransport ? strictSchema(extractionWireSchemaForTargets(targets.map(source => aliases.get(source.id)!))) : request.schema;
  return { request: { ...request, user, schema }, restore: data => {
    const restored = restore(data);
    if (focusedTransport) {
      const descriptor = { kind, targetIds: targets.map(source => source.id), contextIds: context.map(source => source.id), slots, structuralHeaderIds };
      if (!focusedContract) return expandFocusedExtraction(restored, descriptor);
      const evidence = recover ? new Map(targets.map(source => [source.id, typeof source.text === "string" ? source.text : ""])) : undefined;
      return expandFocusedContract(restored, descriptor, evidenceOnly, evidence);
    }
    if (factTransport) return expandFactExtraction(restored, targets.map(source => source.id), context.map(source => source.id));
    if (partitionedTransport) return expandPartitionedExtraction(restored, targets.map(source => source.id), context.map(source => source.id));
    if (typedTransport) return expandTypedExtraction(restored, targets.map(source => source.id), context.map(source => source.id));
    return quotationTransport ? expandExtraction(restored, targets.map(source => source.id), context.map(source => source.id), { coveragePolicy: request.transport === "quotation-v5" ? "retain_partial" : "strict" }) : restored;
  } };
}

function reserveQuota(tokens: number): void {
  const now = Date.now(); const date = new Date(now).toISOString().slice(0, 10);
  if (now - quotaWindow >= 60000) { quotaWindow = now; windowReservation = 0; }
  if (date !== dailyDate) { dailyDate = date; dailyReservation = 0; }
  if (tokens > 7500) throw new ProcessingError("limit_exceeded", "This extraction chunk is too large for the free model quota. Split the document into smaller sections.");
  if (dailyReservation + tokens > 180000) throw new ProcessingError("quota", "The local daily free-tier safety budget has been reached. Completed chunks are saved; resume after the daily quota resets.", true, 24 * 60 * 60 * 1000);
  if (windowReservation + tokens > 7500) throw new ProcessingError("quota", "Waiting for the free model token quota. Completed chunks are saved and will be reused when processing resumes.", true, Math.max(1000, 60000 - (now - quotaWindow)));
  windowReservation += tokens; dailyReservation += tokens;
}

async function requestGroq(request: AIRequest, options: AIOptions): Promise<AIResult> {
  requireLiveAI(options); checkCancelled(options.signal);
  const configuration = liveAIConfiguration(options);
  const { reasoning_effort, reasoning_format } = groqModelProfile(configuration.model);
  const Groq = (await import("groq-sdk")).default;
  const client = new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 0, timeout: 45000 });
  const wire = compactExtractionRequest(request);
  const estimatedInput = Math.ceil((wire.request.system.length + wire.request.user.length + JSON.stringify(wire.request.schema).length) / 3);
  reserveQuota(estimatedInput + request.maxOutputTokens);
  const started = Date.now();
  const maxAttempts = options.maxTransportAttempts === 1 ? 1 : 2;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    checkCancelled(options.signal);
    try {
      const response = await bounded(client.chat.completions.create({ model: configuration.model, messages: [{ role: "system", content: wire.request.system }, { role: "user", content: wire.request.user }], reasoning_effort, ...(reasoning_format ? { reasoning_format } : {}), temperature: 0,
        max_completion_tokens: request.maxOutputTokens, response_format: { type: "json_schema", json_schema: { name: `fieldops_${request.purpose}_${createHash("sha256").update(JSON.stringify(wire.request.schema)).digest("hex").slice(0, 12)}`, strict: true, schema: wire.request.schema } } }, { signal: options.signal }), 45000, options.signal);
      const choice = response.choices[0];
      const result: AIResult = { data: choice?.message.content ?? null, model: configuration.model, inputTokens: response.usage?.prompt_tokens ?? 0, outputTokens: response.usage?.completion_tokens ?? 0, usageAvailable: !!response.usage, costUsd: response.usage ? "0" : null, elapsedMs: Date.now() - started, finishReason: choice?.finish_reason ?? "missing", contentCharacters: choice?.message.content?.length ?? 0, reasoningCharacters: choice?.message.reasoning?.length ?? 0 };
      if (!choice || choice.finish_reason !== "stop" || !choice.message.content) throw new RejectedResponse("The model returned an incomplete extraction. Split this section into fewer rows and retry; no partial model output was accepted.", result);
      let data: unknown; try { data = JSON.parse(choice.message.content); } catch { throw new RejectedResponse("The model did not return valid structured data. Retry the failed section.", result, true); }
      try { data = wire.restore(data); }
      catch (error) {
        // Normalization emits static, application-owned error messages. Preserve
        // their schema/coverage/evidence cause without exposing raw responses.
        if (error instanceof ProcessingError) throw new RejectedResponse(error.message, { ...result, data }, error.retryable, error.code);
        throw new RejectedResponse("The model returned evidence outside its supplied source records. The interpretation was rejected.", { ...result, data });
      }
      return { ...result, data };
    } catch (error) {
      if (options.signal?.aborted) throw new ProcessingError("cancelled", "Extraction cancelled. Saved parser and extraction chunks remain available.");
      if (error instanceof ProcessingError) throw error;
      const status = (error as { status?: number }).status;
      const schemaDiagnostic = providerSchemaDiagnostic(error);
      if (schemaDiagnostic) throw new ProviderSchemaError(schemaDiagnostic);
      const payload = (error as { error?: { error?: { code?: string; message?: unknown; failed_generation?: unknown }; code?: string; message?: unknown; failed_generation?: unknown } }).error;
      const validation = payload?.error ?? payload;
      if (status === 400 && validation?.code === "json_validate_failed" && typeof validation.failed_generation === "string") {
        throw new RejectedResponse("The provider rejected its generated structured output. No interpretation was accepted; retry this quotation section or use manual review.", { data: validation.failed_generation, model: configuration.model, inputTokens: 0, outputTokens: 0, elapsedMs: Date.now() - started, costUsd: null, finishReason: "provider_schema_rejected", usageAvailable: false, providerError: { code: validation.code, message: typeof validation.message === "string" ? validation.message : null } });
      }
      if (status === 429) {
        const headers = (error as { headers?: { get?(key: string): string | null; [key: string]: unknown } }).headers;
        const raw = headers?.get?.("retry-after") ?? headers?.["retry-after"];
        const retryAfterMs = typeof raw === "string" && Number.isFinite(Number(raw)) ? Math.max(1000, Number(raw) * 1000) : 60000;
        throw new ProcessingError("quota", "The Groq free-tier quota is currently exhausted. Processing will resume from saved chunks after quota reset; no paid fallback is used.", true, retryAfterMs);
      }
      if (status === 401 || status === 403) throw new AIUnavailableError("The Groq key is invalid or the configured model is unavailable to this account. Check your Free Plan key and model permissions.");
      if (attempt + 1 < maxAttempts && (status === undefined || status >= 500)) {
        // Retry only transient transport failures, and reserve their worst-case usage too.
        reserveQuota(estimatedInput + request.maxOutputTokens);
        continue;
      }
      throw new ProcessingError("model_error", "The model request failed. Your quotation text was not added to application logs. Check model configuration and retry the failed file.", status === undefined || status >= 500);
    }
  }
  throw new ProcessingError("model_error", "The model request failed after the bounded retry limit.", true);
}
