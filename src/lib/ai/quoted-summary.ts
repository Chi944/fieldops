import { D, decimal, money } from "../domain/numeric";
import { quotedLineDiscrepancy } from "../domain/calculate";
import { field, valueOf, type FieldValue, type Quotation, type SourceSpan } from "../domain/types";
import type { ExtractedChunk } from "./schema";

// Retain purely descriptive notices verbatim. A qualification, date, price,
// instruction or stray clause leaves the whole record for manual review.
function disclosure(text: string) {
  const clauses = text.trim().replace(/\.$/, "").split(/[;,]/).map(c => c.trim());
  return /^(?:fictional|synthetic|sample|illustrative|example|demonstration|mock|test)\b/i.test(clauses[0])
    && clauses.every(c => /^(?:(?:fictional|synthetic|sample|illustrative|example|demonstration|mock|test)(?: (?:benchmark|sample|test))? (?:document|quote|quotation|invoice|data)|self[ -]authored|no real (?:supplier|vendor|customer)|for (?:training|demonstration|illustration|testing) only)$/i.test(c));
}

export function captureDisclosures(q: Quotation, chunk: ExtractedChunk, targets: SourceSpan[], referenced: Set<string>) {
  for (const s of targets) {
    if (!disclosure(s.text)) continue;
    const row = chunk.coverage.find(c => c.sourceId === s.id);
    if (row?.disposition !== "uninterpreted" || !row.reason.startsWith("This target source has no extracted field")) continue;
    const existing = q.attributes.find(a => a.key === "documentNotice" && a.value.raw === s.text && a.value.value === s.text);
    if (existing) existing.value.sourceIds = [...new Set([...existing.value.sourceIds, s.id])];
    else q.attributes.push({ key: "documentNotice", label: "Document notice", type: "text", value: field(s.text, [s.id]) });
    referenced.add(s.id);
    row.disposition = "used";
  }
}

const amount = "(\\d{1,16}(?:\\.\\d{1,2})?)";
const subtotal = new RegExp("^sub[ -]?total:? ([A-Z]{3}) " + amount + "$", "i");
const shipping = new RegExp("^(?:shipping|freight|delivery):? ([A-Z]{3}) " + amount + "$", "i");
const tax = new RegExp("^(tax|vat|gst):? (\\d{1,2}(?:\\.\\d{1,3})?)%; all prices \\1[ -]exclusive; \\1 amount:? ([A-Z]{3}) " + amount + "$", "i");
const total = new RegExp("^(?:quoted|grand) total:? ([A-Z]{3}) " + amount + "(; (?:delivery|shipping|freight) excluded and (?:not priced|unpriced))?$", "i");
const scopeWarning = "Charge type, scope or billing period lacks explicit supporting evidence. Review its original wording before comparing costs.";

function cited(f: FieldValue, id: string) {
  return f.origin === "supplier" && f.state === "value" && f.sourceIds.length === 1 && f.sourceIds[0] === id;
}

function contiguous(block: SourceSpan[]) {
  const first = block[0];
  if (first.kind === "sheet") return block.length === 1 && !!first.cell && !!first.sheet;
  if (first.kind === "text") return block.every((s, i) => s.kind === "text" && s.start !== undefined && s.end !== undefined
    && (!i || (s.start > block[i - 1].end! && s.start - block[i - 1].end! <= 2)));
  return first.kind === "pdf_text" && !!first.page && block.every((s, i) => s.kind === "pdf_text" && s.page === first.page && !!s.box
    && (!i || (s.box.y > block[i - 1].box!.y && s.box.y - block[i - 1].box!.y <= 40 && Math.abs(s.box.x - first.box!.x) <= 8)));
}

// Establish inclusion in this quoted basket only. A matching sum alone never
// establishes scope, a future rate, or a rule for allocating charges to items.
export function reconcileSummary(q: Quotation, chunk: ExtractedChunk, targets: SourceSpan[]) {
  const code = valueOf(q.currency);
  const warnings = q.manifest.warnings.some(w => q.format !== "csv" || !/^CSV delimiter: (?:tab|[,;|])\. Source row numbers identify logical records, including quoted multiline fields\.$/.test(w));
  if (!code || !q.manifest.complete || warnings || q.issues.length || chunk.uncertainties.length
    || !q.items.length || q.charges.length < 1 || q.charges.length > 2 || q.charges.length !== chunk.charges.length) return;
  if (q.sources.some(s => s.kind === "ocr" || s.kind === "page")) return;
  const start = q.sources.findIndex(s => subtotal.test(s.text.split(/\r?\n/)[0].trim()));
  if (start < 0) return;
  const block = q.sources.slice(start, start + (q.sources[start].kind === "sheet" ? 1 : 2 + q.charges.length));
  if (!contiguous(block) || !block.every(s => targets.some(t => t.id === s.id))) return;
  const lines = block.flatMap(s => s.text.split(/\r?\n/).map(text => ({ text: text.trim(), id: s.id })));
  if (block.length !== (block[0].kind === "sheet" ? 1 : q.charges.length + 2) || lines.length !== q.charges.length + 2) return;
  const first = lines[0], last = lines.at(-1)!, taxLine = lines.at(-2)!;
  const sub = subtotal.exec(first.text), end = total.exec(last.text), vat = tax.exec(taxLine.text);
  const freight = lines.length === 4 ? shipping.exec(lines[1].text) : null;
  if (!sub || !end || !vat || (lines.length === 4 && (!freight || end[3]))
    || sub[1] !== code || end[1] !== code || vat[3] !== code || (freight && freight[1] !== code)
    || !cited(q.statedSubtotal, first.id) || !decimal(valueOf(q.statedSubtotal))?.eq(sub[2])
    || !cited(q.statedTotal, last.id) || !decimal(valueOf(q.statedTotal))?.eq(end[2])) return;

  // Do not infer scope across competing totals, exclusions or item exceptions.
  const outside = q.sources.filter(s => !block.includes(s));
  if (outside.some(s => /\b(?:sub[ -]?total|total|tax(?:es|able|ation)?|gst|vat|freight|shipping|surcharges?|discounts?|charges?|rebates?|fees?|waived|dut(?:y|ies)|handling|exempt|levy|rounding|deposits?)\b/i.test(s.text)
    || /\bdelivery\b/i.test(s.text.replace(/\bscope:[^0-9$€£¥\n]*?;\s*delivery (?:coordination|planning|management)\.?\s*$/i, ""))
    || /\bdelivery\b/i.test(s.text) && /\b(?:included|excluded|payable|free|additional|per item|per line|only|unless|except)\b/i.test(s.text))) return;

  let sum = new D(0);
  const lineIds = new Set<string>();
  for (const item of q.items) {
    const price = decimal(valueOf(item.unitPrice)), qty = decimal(valueOf(item.quantity)), line = decimal(valueOf(item.lineAmount));
    const id = item.lineAmount.sourceIds[0];
    if (!line || !price || !qty || price.lt(0) || qty.lte(0) || line.lt(0) || line.gte("1e16") || line.dp() > 2
      || !item.quantity.sourceIds.length || !item.unitPrice.sourceIds.length || !item.currency.sourceIds.length
      || !cited(item.lineAmount, id) || lineIds.has(id) || !q.sources.slice(0, start).some(s => s.id === id)
      || item.discount || quotedLineDiscrepancy(item) || !new D(money(price.mul(qty), code)).eq(line)
      || valueOf(item.currency) !== code || item.taxBasis === "inclusive"
      || (item.taxRate.state !== "not_stated" && !decimal(valueOf(item.taxRate))?.eq(vat[2]))) return;
    lineIds.add(id);
    sum = sum.plus(line);
  }
  const pretax = sum.plus(freight?.[2] ?? 0);
  if (!sum.eq(sub[2]) || !sum.gt(0) || !new D(vat[4]).gt(0) || (freight && !new D(freight[2]).gt(0))
    || !pretax.plus(vat[4]).eq(end[2]) || !new D(money(pretax.mul(vat[2]).div(100), code)).eq(vat[4])) return;

  // The focused decoder emits four ordered metadata fields per charge.
  // Do not turn a generic blocked row into a pass if any other assertion
  // (including label, type, period, or extra attribute) can explain it.
  const metadata = chunk.attributes.filter(a => a.key.startsWith("metadata."));
  if (metadata.length !== q.charges.length * 4 || chunk.attributes.some(a => !a.key.startsWith("metadata.") && a.sourceIds.some(id => block.some(s => s.id === id)))) return;
  const kinds = new Set<string>();
  for (const [index, charge] of q.charges.entries()) {
    const isTax = charge.kind === "tax";
    if ((!isTax && (charge.kind !== "shipping" || !freight)) || kinds.has(charge.kind) || charge.itemId || charge.appliesTo === "item" || charge.billingPeriod) return;
    kinds.add(charge.kind);
    const { id, text } = isTax ? taxLine : lines[1];
    const labelPattern = isTax ? /^(?:tax|gst|vat)(?: amount)?$/i : /^(?:freight|shipping|delivery)(?: cost)?$/i;
    const [label, kind, period, scope] = metadata.slice(index * 4, index * 4 + 4);
    if ([label, kind, period, scope].map(a => a.key).join() !== "metadata.label,metadata.kind,metadata.billingPeriod,metadata.appliesTo"
      || [label, kind, period, scope].some(a => a.type !== "text" || (a.state === "not_stated" ? !!a.raw || a.sourceIds.length > 0
        : a.state !== "value" || !a.raw || a.sourceIds.length !== 1 || a.sourceIds[0] !== id || !text.includes(a.raw)))
      || kind.value !== charge.kind || !(isTax ? /\b(?:tax|vat|gst)\b/i : /\b(?:shipping|delivery|freight)\b/i).test(kind.raw!)
      || (label.value && (!labelPattern.test(label.value) || !text.toLowerCase().includes(label.value.toLowerCase().split(" ")[0]))) || period.state !== "not_stated"
      || (scope.value && !["quotation", "unknown"].includes(scope.value))
      || !cited(charge.amount, id) || !decimal(valueOf(charge.amount))?.eq(isTax ? vat[4] : freight![2])
      || !cited(charge.currency, id) || valueOf(charge.currency) !== code) return;
    const row = chunk.coverage.find(c => c.sourceId === id);
    if (!row || (row.disposition !== "used" && !(row.disposition === "uninterpreted" && row.reason === scopeWarning))) return;
  }

  const sourceIds = [...new Set([...block.map(s => s.id), ...lineIds, ...q.currency.sourceIds,
    ...q.items.flatMap(item => [...item.quantity.sourceIds, ...item.unitPrice.sourceIds, ...item.currency.sourceIds])])];
  const inputPaths = ["currency", "statedSubtotal", "statedTotal", ...q.items.flatMap(i =>
    ["unitPrice", "quantity", "lineAmount", "currency", "taxBasis", "taxRate"].map(key => "items." + i.id + "." + key)),
    ...q.charges.flatMap(c => ["charges." + c.id + ".amount", "charges." + c.id + ".currency"])];
  for (const charge of q.charges) {
    charge.appliesTo = "quotation";
    charge.summaryProof = { sourceIds: [...new Set([...charge.amount.sourceIds, ...sourceIds])], inputPaths, version: "quoted-summary-1" };
    const row = chunk.coverage.find(c => c.sourceId === charge.amount.sourceIds[0])!;
    row.disposition = "used";
    row.reason = "Charge included in reconciled quoted total.";
  }
  for (const item of q.items) {
    item.taxBasis = "exclusive";
    item.sourceIds = [...new Set([...item.sourceIds, taxLine.id])];
  }
}
