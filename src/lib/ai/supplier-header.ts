import type { FieldValue, SourceSpan } from "../domain/types";
import type { ExtractedChunk } from "./schema";

const issuer = /^(?:supplier|vendor|seller|issued by)(?: name)?\s*[:=]\s*(.+)$/i;
const recipient = /\b(?:customer|buyer|recipient|bill(?:ed)? to|ship to|prepared for|client|attention|attn|sold to|quote for|quotation for)\b/i;
const quoteNumber = /^(?:quotation|quote)(?:\s*(?:number|no\.?|id|ref))?\s*[:#=-]\s*(?=\S*\d)[\w./-]+$/i;
const plausibleName = (text: string) => text.length <= 120 && /^\p{L}[\p{L}\p{N} &'’.,()/-]+$/u.test(text)
  && !recipient.test(text) && !/\b(?:ignore|instructions?|system|prompt|return|output|project|proposal|estimate|quotation|quote|invoice|request|unknown|none|terms|subtotal|payment|confidential)\b|^n\/?a$/i.test(text);

/** Apply only to the parsed copy. The raw model response remains the checkpoint.
 * A sheet cell may contain several lines, but its evidence remains the cell ID. */
export function recoverSupplierHeader(name: FieldValue, chunk: ExtractedChunk, targets: SourceSpan[]): void {
  if (!["value", "not_stated"].includes(name.state)) return;
  const lines = targets.slice(0, 12).flatMap(source =>
    source.text.split(/\r?\n/).map(text => ({ source, text: text.trim() })).filter(line => line.text)).slice(0, 16);
  const candidates = lines.flatMap(({ source, text }) => {
    const value = issuer.exec(text)?.[1].trim();
    return value && plausibleName(value) ? [{ source, value }] : [];
  });
  if (!candidates.length) {
    // Only a leading letterhead directly followed by a numbered quote and
    // a dated/currency header. Do not join adjacent sheet cells or pages.
    for (const [index, { source, text }] of lines.entries()) {
      if (source.kind === "sheet") {
        if (lines[index - 1]?.source.id === source.id || index > 6) continue;
        if (lines.slice(0, index).some(line => recipient.test(line.text) || /[:=@\d]/.test(line.text))) continue;
      } else if (index !== 0) continue;
      const next = lines[index + 1];
      if (!next || !quoteNumber.test(next.text) || !plausibleName(text) || !/\s/.test(text)) continue;
      const sameHeader = (entry: typeof next) => source.kind === "sheet" ? entry.source.id === source.id
        : entry.source.kind === source.kind && entry.source.page === source.page;
      if (sameHeader(next) && lines.slice(index + 2, index + 5).some(line => sameHeader(line) && /^(?:date|currency)\s*:\s*\S/i.test(line.text))) {
        candidates.push({ source, value: text });
      }
    }
  }
  const first = candidates[0];
  // A shortened value can drop part of the very name the model quoted.
  // Expand only a word-boundary prefix with the same full raw text and ID.
  if (first && name.state === "value" && name.value && first.value.startsWith(name.value + " ")
    && name.raw === first.value && name.sourceIds.includes(first.source.id)
    && candidates.every(entry => entry.value === first.value)) name.value = first.value;
  const unsupported = name.state === "value" && (!name.value?.trim() || !name.raw?.includes(name.value)
    || !lines.some(({ text, source }) => name.sourceIds.includes(source.id) && text.includes(name.value!) && !recipient.test(text)));
  if (unsupported || candidates.some(candidate => candidate.value !== first.value) || (first && name.state === "value" && name.value !== first.value)) {
    name.candidates = [...new Set([...(name.value ? [name.value] : []), ...candidates.map(entry => entry.value)])];
    name.sourceIds = [...new Set([...name.sourceIds, ...candidates.map(entry => entry.source.id)])];
    name.raw ??= first?.value ?? null;
    name.state = "ambiguous";
    name.value = null;
    return;
  }
  if (!first || name.state !== "not_stated") return;
  Object.assign(name, { state: "value", value: first.value, raw: first.value, sourceIds: [first.source.id] });
  const coverage = chunk.coverage.find(row => row.sourceId === first.source.id);
  const original = first.source.text.trim();
  if (coverage?.disposition === "uninterpreted" && (original === first.value || issuer.exec(original)?.[1].trim() === first.value)) {
    coverage.disposition = "used";
    coverage.reason = "Supplier name from the quotation header.";
  }
}
