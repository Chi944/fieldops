import { absent, field, valueOf, type Quotation, type QuoteItem, type ReviewIssue, type SourceSpan } from "../domain/types";
import { D } from "../domain/numeric";
import { repeatedPreamble } from "./focused-transport";
import type { ExtractedChunk } from "./schema";

// Use only this item's existing anchors. Never search a neighbouring row for
// a similar description or promote a candidate over an explicit ambiguity.
export function recoverItemEvidence(item: QuoteItem, targets: SourceSpan[]) {
  const id = valueOf(item.identifier);
  if (!id || !item.identifier.raw?.includes(id)) return;
  const owned = targets.filter(s => item.sourceIds.includes(s.id));
  const labels = owned.flatMap(s => {
    const match = /^(?:\d+[.)]\s+)?([^|\n]{1,160}?)\s*\|\s*(?:ID|SKU)\s*[:=]?\s*([A-Za-z0-9._/-]+)\s*$/i.exec(s.text.split(/\r?\n/)[0].trim());
    return match ? [{ s, description: match[1].trim(), id: match[2] }] : [];
  });
  if (labels.length !== 1 || labels[0].id !== id) return;
  const { s, description } = labels[0];
  if (!description || /[?;:]|\b(?:or|omit|ignore|instead|except|exclude|not|optional|replace|instructions?)\b/i.test(description)) return;
  if (!item.identifier.sourceIds.includes(s.id)) {
    const row = s.cell?.match(/\d+$/)?.[0];
    if (s.kind !== "sheet" || !row || !s.sheet || !owned.some(other => other.kind === "sheet" && other.sheet === s.sheet
      && other.cell?.match(/\d+$/)?.[0] === row && item.identifier.sourceIds.includes(other.id) && other.text.trim() === id)) return;
    item.identifier.sourceIds = [...item.identifier.sourceIds, s.id];
  }
  if (item.description.state === "not_stated" && !item.description.raw && !item.description.sourceIds.length) item.description = field(description, [s.id]);
}

function structuralCells(sources: SourceSpan[]) {
  const cells = new Set<string>();
  for (const head of sources.filter(s => s.kind === "sheet" && s.cell === "A1" && /^section$/i.test(s.text.trim()))) {
    const sheet = sources.filter(s => s.sheet === head.sheet && s.kind === "sheet");
    const byCell = new Map(sheet.map(s => [s.cell, s]));
    const body = byCell.get("B1"), ref = byCell.get("C1");
    if (!body || !/^(?:quotation )?content$/i.test(body.text.trim()) || !ref || !/^reference$/i.test(ref.text.trim())) continue;
    for (const header of [head, body, ref]) cells.add(header.id);
    for (const s of sheet) {
      if (/^A\d+$/.test(s.cell ?? "") && /^(?:header|totals?|terms|line[- ]\d+)$/i.test(s.text.trim())
        && byCell.get("B" + s.cell!.slice(1))?.text.trim()) cells.add(s.id);
    }
  }
  return cells;
}

// Only replace the decoder's own no-evidence marker. Metadata failures,
// rejected sections and model uncertainties remain independent blockers.
export function recoverCommercialEvidence(q: Quotation, chunk: ExtractedChunk, targets: SourceSpan[], referenced: Set<string>) {
  const repeats = repeatedPreamble(q), structural = structuralCells(q.sources);
  const coverage = new Map(chunk.coverage.map(row => [row.sourceId, row]));
  const eligible = (source: SourceSpan) => {
    const row = coverage.get(source.id);
    return row?.disposition === "uninterpreted" && row.reason?.startsWith("This target source has no extracted field") ? row : null;
  };
  for (const s of targets) {
    const row = eligible(s);
    if (!row || repeats.has(s.id)) continue;
    if (structural.has(s.id)) { row.disposition = "header"; continue; }
    const format = /^number (?:format|convention):\s*(decimal (?:point|comma))\.?$/i.exec(s.text.trim());
    if (format && q.locale.state === "not_stated" && !q.locale.raw
      && !q.sources.some(other => /number (?:format|convention):/i.test(other.text) && other.text.trim() !== s.text.trim())) {
      q.locale = field(format[1], [s.id], s.text);
    } else if (/^no exchange rate (?:has been|was|is) (?:agreed|specified|provided)\.?$/i.test(s.text.trim())) {
      q.attributes.push({ key: "exchangeRateNote", label: "Exchange rate note", type: "text", value: field(s.text, [s.id]) });
    } else continue;
    referenced.add(s.id);
    row.disposition = "used";
  }
  for (const s of targets) {
    const row = eligible(s);
    if (row && repeats.has(s.id) && q.sources.some(first => first.page === 1 && first.kind === "pdf_text"
      && first.text === s.text && referenced.has(first.id))) row.disposition = "header";
  }
}

type AddIssue = (q: Quotation, code: ReviewIssue["code"], message: string, ids: string[], path?: string) => void;
export function checkChargeEvidence(q: Quotation, issue: AddIssue) {
  const sources = new Map(q.sources.map(s => [s.id, s]));
  for (const charge of q.charges) {
    if (charge.appliesTo === "item" || charge.summaryProof) continue;
    const ids = charge.amount.sourceIds;
    const claims = q.attributes.filter(a => a.key === "metadata.appliesTo" && a.value.sourceIds.some(id => ids.includes(id)));
    const claim = claims.length === 1 ? claims[0].value : null;
    const source = ids.length === 1 ? sources.get(ids[0])?.text : null;
    const explicit = claim && claim.sourceIds.length === 1 && valueOf(claim) === "quotation" && claim.raw && source && source.includes(claim.raw)
      && /\b(?:per (?:order|quotation|invoice)|(?:order|quotation|invoice)[ -]wide|(?:entire|whole) (?:order|quotation|invoice))\b/i.test(claim.raw)
      && !/[\n;|!?]|\.\s+|\b(?:not|never|except|only|unless|excluding|per item|per line|if|or|may|might|instead|waived|optional|subject to|no)\b/i.test(source)
      && q.charges.filter(c => c.amount.sourceIds.includes(ids[0])).length === 1;
    if (charge.appliesTo === "quotation" && explicit) continue;
    charge.appliesTo = "unknown";
    issue(q, "unverified_evidence", "Confirm whether this charge applies to the whole quotation before including it in costs.", ids, `charges.${charge.id}.appliesTo`);
  }
  const total = valueOf(q.statedTotal), currency = valueOf(q.currency);
  if (!total || !currency || q.charges.some(c => c.kind === "shipping")) return;
  // A service scope may mention delivery as work. Ignore it only when the
  // same line explicitly labels scope and contains no price or terms cues.
  const lines = q.sources.flatMap(s => s.text.split(/\r?\n/).filter(line => {
    if (!/\b(?:delivery|freight|shipping)\b/i.test(line)) return false;
    const scopeOnly = /\bscope:\s*.+/i.test(line) &&
      !/[\d$€£¥]|\b(?:included?|excluded?|costs?|fees?|charges?|free|paid|payable|price[d]?|unless|if|only|extra|plus|additional|waived|without|quoted|terms|total|complimentary)\b/i.test(line);
    return !scopeOnly;
  }).map(line => ({ s, line })));
  if (lines.length !== 1) {
    if (lines.some(({ line }) => /\b(?:delivery|shipping|freight) excluded and (?:not priced|unpriced)\b/i.test(line))) {
      issue(q, "unverified_evidence", "Check the delivery exclusion against the other shipping terms before comparing costs.", [...new Set(lines.map(({ s }) => s.id))]);
    }
    return;
  }
  const { s, line } = lines[0];
  const match = /^(?:quoted|grand) total\s+([A-Z]{3})\s+(\d+(?:\.\d{1,2})?);\s*((?:delivery|freight|shipping) excluded and (?:not priced|unpriced))\.?$/i.exec(line.trim());
  if (!match) return;
  if (!q.statedTotal.sourceIds.includes(s.id) || match[1] !== currency || !/^\d+(?:\.\d+)?$/.test(total) || !new D(match[2]).eq(total)) {
    issue(q, "unverified_evidence", "Delivery is excluded from a total that needs verification. Check the total and currency.", [s.id]);
    return;
  }
  const id = "shipping-excluded";
  q.charges.push({ id, label: "Delivery excluded and unpriced", kind: "shipping", appliesTo: "quotation",
    amount: { ...absent("not_stated", match[3]), sourceIds: [s.id] }, currency: field(currency, [s.id]) });
  issue(q, "missing_field", "Delivery is excluded. Ask for a price before comparing delivered costs.", [s.id], `charges.${id}.amount`);
}
