import { z } from "zod";
import { ProcessingError } from "../processing/errors";
import { D } from "../domain/numeric";
import { billingBasis } from "../domain/billing";
import type { FieldValue, SourceSpan } from "../domain/types";
import { sectionFieldKeys, type ExtractedChunk } from "./schema";
import { commonInstruction, expandFocusedExtraction, focusedExtractionInstruction, focusedExtractionWireSchema, focusedItemWireSchema, type FocusedDescriptor, type FocusedKind } from "./focused-transport";

const addedKeys = ["packageSize", "packageUnit", "minimumOrder", "orderIncrement", "billingBasis", "duration", "scope", "leadTime", "taxRate"] as const;

const billingPhrases: Record<string, RegExp> = {
  hourly: /\b(?:per hour|hourly)\b/i, daily: /\b(?:per day|daily)\b/i,
  monthly: /\b(?:per month|monthly)\b/i, yearly: /\b(?:per year|yearly|annual|annually)\b/i,
  weekly: /\b(?:per week|weekly)\b/i, quarterly: /\b(?:per quarter|quarterly)\b/i,
  fixed_project: /\b(?:fixed fee|fixed project|lump sum|one time)\b/i,
  per_word: /\bper word\b/i, per_unit: /\bper unit\b/i, recurring: /\brecurring\b/i,
};
const normalizedBillingText = (text: string) => text.toLowerCase().replace(/[_/-]+/g, " ").replace(/\s+/g, " ").trim();

/** Conservative phrase gate for comparable v2 assertions, not general entailment.
 * Preserve the assertion for review when only a unit, an adjective in a service
 * description, a conflicting family or uncertain wording supports it. */
export function focusedBillingRequiresReview(field: FieldValue, sources: Map<string, SourceSpan>): boolean {
  const claimed = field.state === "value" ? billingBasis(field.value) : null;
  if (!claimed) return false; // Missing/unsupported bases already have review and calculation guards.
  const raw = normalizedBillingText(field.raw ?? "");
  if (!raw) return true;
  const clauses = field.sourceIds.flatMap(id => (sources.get(id)?.text ?? "").split(/[;|\n]/)).map(normalizedBillingText).filter(clause => clause.includes(raw));
  let supported = false;
  for (const clause of clauses) {
    if (/\b(?:not|no|non|without|excluding|excluded|neither|never|or|either|versus|vs|instead|may|might)\b|n['’]t\b/.test(clause)) return true;
    const families = Object.entries(billingPhrases).filter(([, pattern]) => pattern.test(clause)).map(([key]) => key);
    const labeled = /^(?:billing(?: basis| method)?|pricing basis|charging basis)\s*[:=]\s*(.+?)\.?$/.exec(clause);
    const labeledBasis = labeled ? billingBasis(labeled[1]) : null;
    if (labeledBasis && !families.includes(labeledBasis)) families.push(labeledBasis);
    // A concrete recurrence period is more specific than "recurring" in the same phrase.
    const concrete = families.filter(family => family !== "recurring");
    const relevant = concrete.length ? concrete : families;
    if (relevant.length > 1 || (relevant.length === 1 && relevant[0] !== claimed)) return true;
    const explicit = /\b(?:per (?:hour|day|month|year|week|quarter|word|unit)|fixed fee|lump sum)\b/.test(clause);
    const role = /\b(?:hourly|daily|monthly|yearly|annual|annually|weekly|quarterly|recurring|fixed project|one time) (?:billing|rate|price|fee|charge)\b/.test(clause);
    if (relevant.length === 1 && relevant[0] === claimed && (explicit || role || labeledBasis === claimed)) supported = true;
  }
  return !supported;
}

// An empty array has exactly one meaning on the wire: the source was silent.
// Each actual assertion must carry its own excerpt and at least one citation.
function packageEntries(knownIds: string[], numeric: boolean) {
  const value = numeric ? z.string().regex(/^-?\d+(?:\.\d+)?$/) : z.string().min(1);
  return z.array(z.object({
    state: z.enum(["value", "ambiguous", "not_applicable"]), value: value.nullable(),
    raw: z.string().min(1), sourceIds: z.array(z.enum(knownIds)).min(1),
  }).strict()).max(1);
}

function itemSchema(knownIds: string[], evidenceOnly: boolean) {
  const previous = focusedItemWireSchema(knownIds);
  const text = evidenceOnly ? previous.shape.description : previous.shape.fields.element.omit({ key: true });
  const decimal = evidenceOnly ? previous.shape.quantity : text.extend({ value: z.string().regex(/^-?\d+(?:\.\d+)?$/).nullable() });
  return previous.omit({ fields: true }).extend({ packageSize: evidenceOnly ? packageEntries(knownIds, true) : decimal,
    packageUnit: evidenceOnly ? packageEntries(knownIds, false) : text, minimumOrder: decimal, orderIncrement: decimal,
    billingBasis: text, duration: text, scope: text, leadTime: text, taxRate: decimal }).strict();
}

export function focusedContractWireSchema(kind: FocusedKind, slotIds: string[], knownIds: string[], evidenceOnly = false) {
  if (kind === "document") return focusedExtractionWireSchema(kind, slotIds, knownIds);
  const item = itemSchema(knownIds, evidenceOnly);
  return z.object({ items: z.object(Object.fromEntries(slotIds.map(id => [id, item]))).strict(),
    uncertainties: z.array(z.object({ message: z.string(), sourceIds: z.array(z.enum(knownIds)) }).strict()) }).strict();
}

export function focusedContractInstruction(kind: FocusedKind, evidenceOnly = false): string {
  if (kind === "document") return focusedExtractionInstruction(kind) + (evidenceOnly
    ? "\nRead the issuer from the supplier label or letterhead above the quotation identifier, including a first line inside a multiline cell. Copy the exact name and cite the header. Never substitute the buyer, project or recipient." : "");
  if (evidenceOnly) return `${commonInstruction}
Return the exact requested item slots. Keep descriptions, identifiers, scope, specifications, exclusions and rules in their own slot. Description or identifier must cite its own target. Context only supplies literal currency, column and tax facts. Never borrow another slot's evidence.
packageSize and packageUnit are arrays. Return [] for each absent field, including services. Otherwise give one cited evidence object per field with the exact packaging phrase in raw. Only explicit packaging N/A supports not_applicable. Never infer contents from order quantity.
Record billingBasis from explicit billing wording only, never a unit alone. If unstated, use not_stated. Keep attributes, tiers, discounts and uncertainties as arrays, [] when empty. No guessed ranges, tiers, discount bases or missing terms.`;
  return `${commonInstruction}\nExtract exactly the caller's items object slots. Each slot must contain these named evidence fields exactly once: ${sectionFieldKeys.item.join(",")}. Include every field even when absent; never emit a fields list. Also return kind,taxBasis,attributes,tiers,discounts. attributes,tiers,discounts and uncertainties are JSON arrays, [] when empty, never objects with an items property. Read identifiers for services as well as goods. Never borrow another slot's sources. Description or identifier must cite its own target records; context supplies literal currency/column/tax information only. Keep continuation scope, package contents, minimum orders and exclusions with their own item. packageSize,minimumOrder,orderIncrement and taxRate use canonical decimal strings like quantity and prices, without unit suffixes or ranges. Preserve the exact supplier wording in raw; do not extract a single number from an ambiguous range. Record billingBasis from the supplier's explicit hourly, fixed fee, per-unit or recurring billing wording, retaining its exact excerpt and source IDs. A unit or service-looking description alone does not establish a billing basis. Do not infer a missing basis, duration or scope; use not_stated or cited ambiguous as appropriate. Keep useful industry-specific facts in attributes. kind may be unknown and taxBasis not_stated. Tiers need explicit min/max/unitPrice/unit/basis/sourceIds, null max only for an explicit open end. discounts is an array of zero or one explicit kind/value/basis/alreadyIncluded/sourceIds rule; never invent missing commercial metadata.`;
}

type WireItem = z.infer<ReturnType<typeof itemSchema>>;
type PackageClaim = z.infer<ReturnType<typeof packageEntries>>[number];
const packagingError = () => new ProcessingError("invalid_evidence", "Verify one unambiguous count and unit in the item's original packaging statement.");

// The count and the nested unit can have different verbatim excerpts, but
// both must be supported by the same unambiguous phrase in a target record.
function verifyPackage(size: PackageClaim | undefined, unit: PackageClaim | undefined, targets: Map<string, string>) {
  const claims = [size, unit].filter((field): field is PackageClaim => field?.state === "value");
  for (const c of [size, unit]) {
    if (!c) continue;
    if (c.sourceIds.some(id => !targets.has(id))) throw packagingError();
    if (c.state === "not_applicable" && (c.sourceIds.length !== 1 || !targets.get(c.sourceIds[0])?.split(/[;|\n]/).some(part => part.trim() === c.raw.trim()))) throw packagingError();
  }
  if (!claims.length) return;
  const id = claims[0].sourceIds[0], source = targets.get(id);
  if (!source || claims.some(c => c.sourceIds.length !== 1 || c.sourceIds[0] !== id || !c.value?.trim() || !c.raw.trim())
    || size?.state === "not_applicable" || unit?.state === "not_applicable") throw packagingError();
  const pack = "(?:pack(?:age)?|box|carton|case|bundle|pallet|bag|roll|set|kit)";
  const clauses = [...targets.values()].flatMap(text => text.split(/[;|\n]/)).map(s => s.trim().replace(/\.$/, ""));
  const packaging = clauses.filter(c => new RegExp("\\b" + pack + "\\b", "i").test(c) && /\d/.test(c)
    && !/^(?:qty|quantity|unit price|line amount)\b/i.test(c));
  if (packaging.length !== 1 || clauses.some(c => /\b(?:packaging|pack|package|carton|box)\b[^;]*\b(?:n\/?a|not applicable|unknown|varies)\b/i.test(c))) throw packagingError();
  const phrase = packaging[0];
  if (!source.includes(phrase)) throw packagingError();
  const count = "(\\d+(?:[.,]\\d+)?)", measure = "([\\p{L}]+(?: [\\p{L}]+){0,2})";
  const match = new RegExp("^" + pack + "(?: size| contents)?\\s*(?:of|contains?|[:=x×])\\s*" + count + "(?:\\s*" + measure + ")?(?:\\s+(?:per\\s+|/\\s*)" + pack + ")?$", "iu").exec(phrase)
    ?? new RegExp("^(?:package contents:\\s*)?" + count + "\\s*" + measure + "\\s*(?:per\\s+|/\\s*)" + pack + "$", "iu").exec(phrase);
  if (!match || !new D(match[1].replace(",", ".")).gt(0) || /[.,]\d{3}$/.test(match[1])) throw packagingError();
  const contents = (match[2] ?? "").replace(/\s+per\s+\w+$/i, "");
  if (/\b(?:usd|sgd|eur|gbp|aud|cad|jpy|cny|dollars?|cents?|per|to|or|price|cost|only|each|approx|minimum|maximum)\b/i.test(contents)
    || /^[A-Z]{3}$/.test(contents)) throw packagingError();
  if (size?.state === "value" && (!new D(match[1].replace(",", ".")).eq(size.value!)
    || !phrase.includes(size.raw) || !size.raw.includes(match[1]) || !new RegExp("\\b" + pack + "\\b", "i").test(size.raw))) throw packagingError();
  if (unit?.state === "value" && (contents.toLowerCase() !== unit.value!.trim().toLowerCase()
    || !phrase.includes(unit.raw) || !unit.raw.includes(contents) || (size?.state !== "value" && unit.raw !== phrase))) throw packagingError();
}

// Some models repeat the already-typed MOQ as a text attribute with a unit.
// Keep the original typed field and its entire cited wording. A conflicting
// or unrelated duplicate must still hit the original strict validator.
function redundantMinimum(a: WireItem["attributes"][number], item: WireItem, targets: Map<string, string>) {
  const m = item.minimumOrder, u = item.unit;
  if (a.key !== "minimumOrder" || a.type !== "text" || a.state !== "value" || !a.raw || !a.value
    || m.state !== "value" || !m.value || u.state !== "value" || !u.value
    || a.raw !== m.raw || a.sourceIds.length !== 1 || m.sourceIds.length !== 1 || a.sourceIds[0] !== m.sourceIds[0]
    || !targets.get(a.sourceIds[0])?.split(/[;|\n]/).some(part => part.trim() === a.raw)) return false;
  const phrase = /^(?:minimum order(?: quantity)?|MOQ)\s*[:=]?\s*((\d+(?:\.\d+)?)\s+([\p{L}]+))$/iu.exec(a.raw);
  return !!phrase && phrase[1] === a.value && phrase[2] === m.value && phrase[3] === u.value;
}

/** Decode explicit absence and cited assertions. Never fill missing keys or repair unsupported values. */
export function expandFocusedContract(data: unknown, descriptor: FocusedDescriptor, evidenceOnly = false, targets?: Map<string, string>): ExtractedChunk {
  const checked = focusedContractWireSchema(descriptor.kind, descriptor.slots.map(slot => slot.id), [...descriptor.targetIds, ...descriptor.contextIds], evidenceOnly).safeParse(data);
  if (!checked.success) throw new ProcessingError(checked.error.issues.some(issue => issue.path.includes("sourceIds") || issue.path.includes("itemSourceId")) ? "invalid_evidence" : "invalid_output", "The response did not match its typed focused extraction contract.");
  if (descriptor.kind === "document") return expandFocusedExtraction(checked.data, descriptor);
  const incoming = checked.data as { items: Record<string, z.infer<ReturnType<typeof itemSchema>>>; uncertainties: { message: string; sourceIds: string[] }[] };
  const items = Object.fromEntries(Object.entries(incoming.items).map(([id, candidate]) => {
    const { packageSize, packageUnit, minimumOrder, orderIncrement, billingBasis, duration, scope, leadTime, taxRate, ...core } = candidate;
    if (targets && Array.isArray(packageSize) && Array.isArray(packageUnit)) {
      const owned = descriptor.slots.find(slot => slot.id === id)!.sourceIds;
      const local = new Map(owned.map(key => [key, targets.get(key) ?? ""]));
      verifyPackage(packageSize[0], packageUnit[0], local);
      core.attributes = core.attributes.filter(a => !redundantMinimum(a, candidate, local));
    }
    function unpack(entry: typeof packageSize, key: "packageSize" | "packageUnit") {
      if (!Array.isArray(entry)) return entry;
      if (entry.length === 0) return { state: "not_stated", value: null, raw: null, sourceIds: [] };
      const field = entry[0];
      if (field.state === "not_applicable" && !/\b(?:pack(?:age|aging)?|box|carton)(?:\s+(?:size|unit|contents))?\s*[:=-]?\s*(?:n\/?a|not applicable)\b/i.test(field.raw)) {
        throw new ProcessingError("invalid_evidence", "Package applicability needs explicit packaging evidence.");
      }
      if (!targets && field.state === "value") {
        const contents = /\b(?:pack(?:age)?(?: size| contents)?|box|carton|case|bundle|pallet|bag|roll|set|kit)\s*(?:of|contains?|[:=x×])\s*(\d+(?:[.,]\d+)?)(?!\d|[.,]\d|\s*(?:[-–/]|to\b|or\b))\s*([\p{L} ]{0,32})/iu.exec(field.raw)
          ?? /(?:^|[^\d.,–-])(\d+(?:[.,]\d+)?)\s*([\p{L}][\p{L} ]{0,31}?)\s*(?:per\s+|\/\s*)(?:pack(?:age)?|box|carton|case|bundle|pallet|bag|roll|set|kit)\b/iu.exec(field.raw);
        const supported = contents && field.value && !/\d\s*(?:[-–]|to\b|or\b)\s*\d/i.test(field.raw)
          && !/^(?:usd|sgd|eur|gbp|aud|cad|jpy|cny|dollars?|cents?)\b/i.test(contents[2].trim())
          && new D(contents[1].replace(",", ".")).gt(0) && (key === "packageSize"
          ? new D(contents[1].replace(",", ".")).eq(field.value)
          : contents[2].trim().split(/\s+per\s+/i)[0].toLowerCase() === field.value.trim().toLowerCase());
        if (!supported) {
          throw new ProcessingError("invalid_evidence", "Package contents require an explicit count and packaging phrase.");
        }
      }
      return field;
    }
    const added = { packageSize: unpack(packageSize, "packageSize"), packageUnit: unpack(packageUnit, "packageUnit"), minimumOrder, orderIncrement, billingBasis, duration, scope, leadTime, taxRate };
    const size = added.packageSize, unit = added.packageUnit;
    if (!targets && evidenceOnly && size.state === "value" && unit.state === "value"
      && (size.raw !== unit.raw || !size.sourceIds.some(source => unit.sourceIds.some(other => other === source)))) {
      throw new ProcessingError("invalid_evidence", "Package size and unit must describe the same cited contents.");
    }
    return [id, { ...core, fields: addedKeys.map(key => ({ key, ...added[key] })) }];
  }));
  return expandFocusedExtraction({ items, uncertainties: incoming.uncertainties }, descriptor);
}
