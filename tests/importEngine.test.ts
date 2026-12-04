import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import {
  parseCsvOrPastedText,
  parseExcelBase64,
  parseImportNumber,
} from "../src/domain/import/spreadsheetParser";
import { applyImportedItems } from "../src/domain/import/importApplier";
import {
  getOversAiImportPrompt,
  getOversExampleCsv,
} from "../src/domain/import/aiPrompt";
import type { AppData } from "../src/domain/types";

const EMPTY_DATA: AppData = {
  dataVersion: 1,
  currency: "NOK",
  locale: "nb",
  people: [],
  insurance: [],
  subscriptions: [],
  goals: [],
  incomes: [],
  expenses: [],
  onboardingComplete: false,
};

function makeExcelBase64(sheets: Record<string, (string | number | null)[][]>): string {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return XLSX.write(wb, { type: "base64", bookType: "xlsx" });
}

describe("importEngine", () => {
  it("parses Norwegian and international currency formats safely", () => {
    assert.equal(parseImportNumber("12 500,50 kr"), 12500.5);
    assert.equal(parseImportNumber("-1 290,-"), -1290);
    assert.equal(parseImportNumber("(450,00)"), -450);
    assert.equal(parseImportNumber("$1,250.75"), 1250.75);
    assert.equal(parseImportNumber("12.500"), 12500);
    assert.equal(parseImportNumber("01.05.2026"), null);
    assert.equal(parseImportNumber("12345678901"), null);
    assert.equal(parseImportNumber("25%"), null);
  });

  it("parses canonical Overs CSV example cleanly in both nb and en", () => {
    const nbResult = parseCsvOrPastedText({
      text: getOversExampleCsv("nb"),
      source: "csv",
      fileName: "budsjett.csv",
    });
    assert.equal(nbResult.items.length, 6);
    assert.equal(nbResult.items[0].targetKind, "income");
    assert.equal(nbResult.items[0].category, "Arbeid");
    assert.equal(nbResult.items[0].monthly, 42000);
    assert.equal(nbResult.items[1].targetKind, "expense");
    assert.equal(nbResult.items[1].category, "Bolig");
    assert.equal(nbResult.items[3].targetKind, "insurance");
    assert.equal(nbResult.items[3].category, "Gjensidige");
    assert.equal(nbResult.items[4].targetKind, "subscription");
    assert.equal(nbResult.items[4].category, "Lyd og musikk");
    assert.equal(nbResult.items[5].targetKind, "goal");
    assert.equal(nbResult.items[5].category, "Buffer");

    const enResult = parseCsvOrPastedText({
      text: getOversExampleCsv("en"),
      source: "csv",
      fileName: "budget.csv",
    });
    assert.equal(enResult.items.length, 6);
    assert.equal(enResult.items[0].targetKind, "income");
    assert.equal(enResult.items[3].targetKind, "insurance");
    assert.equal(enResult.items[4].targetKind, "subscription");
    assert.equal(enResult.items[5].targetKind, "goal");
  });

  it("parses Markdown pipe tables copied from an AI chat", () => {
    const markdown = [
      "```markdown",
      "| Type | Navn | Kategori | Beløp | Periode |",
      "| --- | --- | --- | ---: | --- |",
      "| Inntekt | Lønn | Arbeid | 45 000 | Måned |",
      "| Utgift | Strøm | Bolig | 1 800 | Måned |",
      "| Forsikring | Bilforsikring | If | 9 600 | År |",
      "| Abonnement | Netflix | TV og strømming | 159 | Måned |",
      "```",
    ].join("\n");

    const res = parseCsvOrPastedText({ text: markdown, source: "paste" });
    assert.equal(res.items.length, 4);
    assert.equal(res.items[2].targetKind, "insurance");
    assert.equal(res.items[2].category, "If");
    assert.equal(res.items[2].period, "year");
    assert.equal(res.items[2].monthly, 800);
  });

  it("parses a real section-based Norwegian Excel (.xlsx) workbook and skips summary rows", () => {
    const base64 = makeExcelBase64({
      "Budsjett 2026": [
        ["Inntekter", null],
        ["Fastlønn", 44000],
        ["Barnetrygd", 1766],
        ["Sum inntekter", 45766],
        [null, null],
        ["Bolig", null],
        ["Boliglån", 16500],
        ["Strøm / nettleie", 1500],
        ["Felleskostnader", 3800],
        ["Totalt bolig", 21800],
        [null, null],
        ["Forsikringer", null],
        ["Bilforsikring Gjensidige", 8400, "År"],
        ["Innboforsikring", 250, "Måned"],
        [null, null],
        ["Abonnement", null],
        ["Spotify", 129],
        ["SATS", 599],
        [null, null],
        ["Sparing", null],
        ["Globalt indeksfond", 3000],
        ["Rest til overs", 17488],
      ],
      Notater: [["Bare notater"]],
    });

    const res = parseExcelBase64({
      base64,
      fileName: "Mitt budsjett.xlsx",
    });

    assert.equal(res.sheets.length, 2);
    assert.equal(res.selectedSheet, "Budsjett 2026");
    assert.equal(res.items.length, 10);

    // Summary rows were skipped
    const skippedSummary = res.skippedRows.filter((s) => s.reason === "summary");
    assert.equal(skippedSummary.length, 3);

    const byName = new Map(res.items.map((x) => [x.name, x]));
    assert.equal(byName.get("Fastlønn")?.targetKind, "income");
    assert.equal(byName.get("Boliglån")?.category, "Gjeld");
    assert.equal(byName.get("Strøm / nettleie")?.category, "Bolig");
    assert.equal(byName.get("Bilforsikring Gjensidige")?.targetKind, "insurance");
    assert.equal(byName.get("Bilforsikring Gjensidige")?.category, "Gjensidige");
    assert.equal(byName.get("Bilforsikring Gjensidige")?.monthly, 700);
    assert.equal(byName.get("Spotify")?.targetKind, "subscription");
    assert.equal(byName.get("Spotify")?.category, "Lyd og musikk");
    assert.equal(byName.get("SATS")?.targetKind, "subscription");
    assert.equal(byName.get("SATS")?.category, "Trening");
    assert.equal(byName.get("Globalt indeksfond")?.targetKind, "goal");
    assert.equal(byName.get("Globalt indeksfond")?.category, "Fond");
  });

  it("handles 12-month horizontal spreadsheets by averaging monthly values", () => {
    const base64 = makeExcelBase64({
      Årsbudsjett: [
        ["Post", "Jan", "Feb", "Mar", "Apr"],
        ["Strøm", 2400, 2000, 1600, 1200],
        ["Mat og dagligvarer", 6000, 6000, 6000, 6000],
        ["Sum", 8400, 8000, 7600, 7200],
      ],
    });

    const res = parseExcelBase64({ base64, fileName: "aarsbudsjett.xlsx" });
    assert.ok(res.warnings.includes("multi_month_averaged"));
    assert.equal(res.items.length, 2);
    assert.equal(res.items[0].name, "Strøm");
    assert.equal(res.items[0].monthly, 1800);
    assert.equal(res.items[1].monthly, 6000);
  });

  it("handles Norwegian bank CSV exports with Inn/Ut columns and filters internal transfers", () => {
    const bankCsv = [
      "Dato;Forklaring;Ut;Inn",
      "01.05.2026;Lønn arbeidsgiver;;41 500,00",
      "02.05.2026;Kiwi 421 Sentrum;845,50;",
      "03.05.2026;Overføring mellom egne kontoer;5 000,00;",
      "05.05.2026;Telenor Mobil;399,00;",
    ].join("\n");

    const res = parseCsvOrPastedText({ text: bankCsv, source: "csv" });
    assert.equal(res.items.length, 3);
    assert.equal(res.items[0].targetKind, "income");
    assert.equal(res.items[0].monthly, 41500);
    assert.equal(res.items[1].targetKind, "expense");
    assert.equal(res.items[1].category, "Mat og husholdning");
    assert.equal(res.items[2].targetKind, "subscription");
    assert.equal(res.items[2].category, "Mobil");
    assert.ok(res.skippedRows.some((s) => s.reason === "transfer"));
  });

  it("flags duplicates against existing AppData and applies approved items cleanly", () => {
    const existing: AppData = {
      ...EMPTY_DATA,
      subscriptions: [
        {
          id: "s-1",
          name: "Spotify",
          category: "Lyd og musikk",
          monthly: 129,
          renewal: "",
        },
      ],
    };

    const parsed = parseCsvOrPastedText({
      text: getOversExampleCsv("nb"),
      source: "csv",
      existingData: existing,
    });

    const spotify = parsed.items.find((i) => i.name === "Spotify");
    assert.ok(spotify?.duplicateOf);
    assert.equal(spotify?.selected, false);

    // Apply only default-selected items (5 of 6, skipping Spotify duplicate)
    const applied = applyImportedItems(existing, parsed.items, "2026-12");
    assert.equal(applied.addedCount, 5);
    assert.equal(applied.counts.income, 1);
    assert.equal(applied.counts.expense, 2);
    assert.equal(applied.counts.insurance, 1);
    assert.equal(applied.counts.subscription, 0);
    assert.equal(applied.counts.goal, 1);
    assert.equal(applied.data.subscriptions.length, 1);
    assert.equal(applied.data.incomes.length, 1);
    assert.equal(applied.data.expenses.length, 2);
    assert.equal(applied.data.insurance.length, 1);
    assert.equal(applied.data.goals.length, 1);
  });

  it("provides bilingual AI prompts with exact column spec", () => {
    const nb = getOversAiImportPrompt("nb");
    const en = getOversAiImportPrompt("en");
    assert.ok(nb.includes("Type;Navn;Kategori;Beløp;Periode;Notat"));
    assert.ok(en.includes("Type;Name;Category;Amount;Period;Note"));
  });
});
