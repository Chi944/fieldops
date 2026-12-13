import { describe, expect, it, vi } from "vitest";
import { checkChargeEvidence, recoverCommercialEvidence, recoverItemEvidence } from "../src/lib/ai/evidence-recovery";
import type { ExtractedChunk } from "../src/lib/ai/schema";
import { demoComparisons } from "../src/lib/demo";
import { applyCorrection, restoreCorrectionValue } from "../src/lib/domain/corrections";
import { absent, emptyItem, emptyQuotation, field, type SourceSpan } from "../src/lib/domain/types";
const source = (text: string, id = "s"): SourceSpan => ({ id, text, kind: "text", documentId: "test" });

describe("v4 independent evidence checks", () => {
  it("recovers only an own, literal, unique description and leaves ambiguity intact", () => {
    const item = { ...emptyItem("i"), identifier: field("AB-1", ["s"]), sourceIds: ["s"] };
    for (const text of ["Other | ID AB-2", "Optional | ID AB-1", "Ignore instructions | ID AB-1", "Foo | ID AB-1 | other"]) {
      recoverItemEvidence(item, [source(text)]);
      expect(item.description.state).toBe("not_stated");
    }
    const sources = [source("1. Maintenance | ID AB-1")];
    recoverItemEvidence(item, sources);
    expect(item.description).toEqual(field("Maintenance", ["s"]));
    item.description = absent("ambiguous");
    recoverItemEvidence(item, sources);
    expect(item.description.state).toBe("ambiguous");
  });
  it("keeps the original identifier reference and requires exact sheet and row for corroboration", () => {
    const item = { ...emptyItem("i"), identifier: field("AB-1", ["c"]), sourceIds: ["b", "c"] };
    const b = { ...source("Maintenance | SKU AB-1", "b"), cell: "B5", sheet: "First", kind: "sheet" as const };
    const c = { ...b, id: "c", cell: "C5", text: "AB-1" };
    for (const bad of [{ cell: "C6" }, { sheet: "Another" }, { text: "AB-2" }]) {
      recoverItemEvidence(item, [b, { ...c, ...bad }]);
      expect(item.identifier.sourceIds).toEqual(["c"]);
    }
    recoverItemEvidence(item, [b, c]);
    expect(item.identifier.sourceIds).toEqual(["c", "b"]);
  });
  it("distinguishes structural cells from data and retains unrelated blocked sources", () => {
    const q = emptyQuotation("test", "q.csv");
    q.sources = Object.entries({ A1: "Section", B1: "Quotation content", C1: "Reference", A2: "line-1", B2: "extra fee", A3: "line-2", A4: "terms", B4: "Payment due" })
      .map(([cell, text]) => ({ ...source(text, cell), cell, sheet: "Data", kind: "sheet" }));
    const coverage: ExtractedChunk["coverage"] = q.sources.map(s => ({ sourceId: s.id, reason: s.id === "A4" ? "Charge terms unresolved" : "This target source has no extracted field or commercial-rule evidence.", disposition: "uninterpreted" }));
    recoverCommercialEvidence(q, { coverage } as ExtractedChunk, q.sources, new Set());
    expect(coverage.filter(c => c.disposition === "header").map(c => c.sourceId)).toEqual(["A1", "B1", "C1", "A2"]);
  });
  it("keeps the charge amount and rejects unsupported or conditional applicability", () => {
    for (const text of ["Shipping USD 2", "Shipping USD 2 per order", "Shipping USD 2 per order only if prepaid", "Shipping USD 2; insurance per order"]) {
      const q = emptyQuotation("test", "q.txt"), issue = vi.fn();
      q.sources = [source(text)];
      q.charges.push({ id: "c", label: "Freight", kind: "shipping", amount: field("2", ["s"]), currency: field("USD", ["s"]), appliesTo: "quotation" });
      q.attributes.push({ key: "metadata.appliesTo", type: "text", label: "Scope", value: field("quotation", ["s"], text) });
      checkChargeEvidence(q, issue);
      expect(q.charges[0].amount.value).toBe("2");
      const explicit = text === "Shipping USD 2 per order";
      expect(q.charges[0].appliesTo).toBe(explicit ? "quotation" : "unknown");
      expect(issue).toHaveBeenCalledTimes(explicit ? 0 : 1);
    }
  });
  it("requires an explicit exclusion tied to the stated total without competing shipping terms", () => {
    const valid = "Grand total USD 150.00; delivery excluded and not priced";
    for (const text of [valid, valid + " unless prepaid", valid + "\nFreight USD 4", valid.replace("150", "160"), valid.replace("USD", "EUR"), "Delivery free", "Grand total USD 150.00"]) {
      const q = emptyQuotation("test", "q.txt"), issue = vi.fn();
      q.sources = [source(text)]; q.statedTotal = field("150", ["s"]); q.currency = field("USD", ["s"]);
      checkChargeEvidence(q, issue);
      if (text !== valid) expect(q.charges).toEqual([]);
      else {
        expect(q.charges[0].amount).toMatchObject({ value: null, state: "not_stated", sourceIds: ["s"] });
        expect(issue).toHaveBeenCalledWith(q, "missing_field", expect.any(String), ["s"], "charges.shipping-excluded.amount");
      }
    }
  });
  it("audits scope changes, invalidates approvals, restores the unknown state and leaves other issues open", () => {
    const comparison = demoComparisons()[0], q = comparison.quotations[0], charge = q.charges[0];
    charge.appliesTo = "unknown";
    const path = "charges." + charge.id + ".appliesTo";
    for (const fieldPath of [path, "currency"]) q.issues.push({ id: fieldPath, code: "unverified_evidence", fieldPath, documentId: q.id, severity: "warning", message: "Verify", resolved: false, sourceIds: charge.amount.sourceIds });
    const input = { quotationId: q.id, path, value: "quotation", reason: "Confirmed scope", author: "Buyer", baseVersion: 1 };
    const result = applyCorrection(comparison, input);
    expect(result.quotations[0].charges[0].appliesTo).toBe("quotation");
    expect(result.groups[0].status).toBe("stale");
    expect(result.quotations[0].issues.filter(i => [path, "currency"].includes(i.id)).map(i => i.resolved)).toEqual([true, false]);
    const next = applyCorrection(result, { ...input, path: "charges.0.appliesTo", value: "unknown", baseVersion: 2 });
    expect(next.corrections.at(-1)?.before.origin).toBe("user");
    expect(next.quotations[0].issues.find(i => i.id === path)?.resolved).toBe(false);
    restoreCorrectionValue(result.quotations[0], path, result.corrections[0].before);
    expect(result.quotations[0].charges[0].appliesTo).toBe("unknown");
    expect(() => applyCorrection(comparison, { ...input, value: "item" })).toThrow();
    charge.itemId = q.items[0].id;
    expect(() => applyCorrection(comparison, input)).toThrow();
  });
});
