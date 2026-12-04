import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildCsvExport,
  buildJsonExportPayload,
  escapeCsvCell,
} from "../src/domain/exportEngine";
import {
  formatRenewalCountdown,
  getUpcomingRenewals,
} from "../src/domain/renewalsEngine";
import {
  estimateMonthlyReferenceNok,
  getExpenseReferenceCategory,
} from "../src/domain/referenceEstimates";
import { migrateAppData } from "../src/domain/migrations";

describe("exportEngine", () => {
  it("protects against spreadsheet formula injection and escapes delimiters", () => {
    assert.equal(escapeCsvCell("=SUM(A1:A5)", ";"), "'=SUM(A1:A5)");
    assert.equal(escapeCsvCell("+cmd|' /C calc'!A0", ","), "'+cmd|' /C calc'!A0");
    assert.equal(escapeCsvCell("Mat; drikke", ";"), '"Mat; drikke"');
    assert.equal(escapeCsvCell('Med "anførsel"', ","), '"Med ""anførsel"""');
    assert.equal(escapeCsvCell(-250, ";"), "-250");
  });

  it("builds CSV with UTF-8 BOM, localized delimiter, and all 5 item types", () => {
    const data = migrateAppData({
      locale: "nb",
      currency: "NOK",
      people: [{ id: "p1", name: "Alex", color: "#0B6B50" }],
      incomes: [
        {
          id: "in1",
          name: "Lønn",
          category: "Lønn",
          monthly: 45000,
          splits: [{ personId: "p1", share: 100 }],
        },
      ],
      expenses: [
        {
          id: "e1",
          name: "Mat og dagligvarer",
          category: "Mat og husholdning",
          monthly: 6000,
        },
      ],
      insurance: [
        {
          id: "i1",
          type: "Innboforsikring",
          provider: "If",
          monthly: 250,
          coverage: "Super",
          renewal: "15.01.2027",
        },
      ],
      subscriptions: [
        {
          id: "s1",
          name: "Strømming",
          category: "TV og strømming",
          monthly: 159,
          renewal: "20.12.2026",
        },
      ],
      goals: [
        {
          id: "g1",
          name: "Bufferkonto",
          category: "Buffer",
          target: 50000,
          saved: 20000,
          targetDate: "01.12.2027",
          monthly: 3000,
        },
      ],
    });

    const csvNb = buildCsvExport(data, "Privat", "nb");
    assert.ok(csvNb.startsWith("\uFEFF"));
    const linesNb = csvNb.slice(1).split("\r\n");
    assert.equal(linesNb.length, 6); // header + 5 items
    assert.ok(linesNb[0].includes("Budsjett;Type;Kategori;Navn"));
    assert.ok(linesNb[1].includes("Privat;Inntekt;"));
    assert.ok(linesNb[3].includes("Privat;Forsikring;"));
    assert.ok(linesNb[5].includes("Privat;Sparing;Buffer;Bufferkonto"));

    const csvEn = buildCsvExport(data, "Personal", "en");
    const linesEn = csvEn.slice(1).split("\r\n");
    assert.ok(linesEn[0].includes("Budget,Type,Category,Name"));
    assert.ok(linesEn[1].includes("Personal,Income,"));
  });

  it("includes both active data and full budgets list in JSON export", () => {
    const active = migrateAppData({ budgetName: "Privat" });
    const family = migrateAppData({ budgetName: "Familie" });
    const payload = buildJsonExportPayload({
      exportedAt: "2026-12-04T07:00:00.000Z",
      account: { name: "Test User", email: "test@oversfinance.no" },
      activeBudgetId: "b1",
      activeData: active,
      budgets: [
        { id: "b1", name: "Privat", storage: "cloud", role: "owner", data: active },
        { id: "b2", name: "Familie", storage: "cloud", role: "member", data: family },
      ],
    });

    assert.equal(payload.data.budgetName, "Privat");
    assert.equal(payload.budgets?.length, 2);
    assert.equal(payload.budgets?.[1].name, "Familie");
  });
});

describe("renewalsEngine", () => {
  it("collects and sorts upcoming insurance and subscription renewals", () => {
    const now = new Date(2026, 11, 4); // 04.12.2026
    const data = migrateAppData({
      insurance: [
        {
          id: "i1",
          type: "Bilforsikring",
          provider: "If",
          monthly: 800,
          coverage: "",
          renewal: "20.12.2026",
        },
        {
          id: "i2",
          type: "Husforsikring",
          provider: "Tryg",
          monthly: 500,
          coverage: "",
          renewal: "01.12.2026", // 3 days ago (within -30d window)
        },
        {
          id: "i3",
          type: "Reiseforsikring",
          provider: "If",
          monthly: 200,
          coverage: "",
          renewal: "01.01.2029", // >365d ahead -> excluded
        },
      ],
      subscriptions: [
        {
          id: "s1",
          name: "Mobil",
          category: "Mobil",
          monthly: 349,
          renewal: "10.12.2026",
        },
      ],
    });

    const renewals = getUpcomingRenewals(data, now, "all", "nb");
    assert.equal(renewals.length, 3);
    assert.equal(renewals[0].sourceId, "i2");
    assert.equal(renewals[0].daysUntil, -3);
    assert.equal(renewals[1].sourceId, "s1");
    assert.equal(renewals[1].daysUntil, 6);
    assert.equal(renewals[2].sourceId, "i1");
    assert.equal(renewals[2].daysUntil, 16);

    assert.equal(formatRenewalCountdown(-3, "nb"), "3 dager siden");
    assert.equal(formatRenewalCountdown(0, "en"), "Today");
    assert.equal(formatRenewalCountdown(6, "nb"), "Om 6 dager");
  });
});

describe("referenceEstimates", () => {
  it("matches Norwegian and English categories and computes rounded NOK estimates", () => {
    assert.equal(getExpenseReferenceCategory("Mat og dagligvarer"), "food");
    assert.equal(getExpenseReferenceCategory("Groceries"), "food");
    assert.equal(getExpenseReferenceCategory("Boliglån"), null);

    const oneAdultFood = estimateMonthlyReferenceNok("food", 1, 0);
    const familyFood = estimateMonthlyReferenceNok("food", 2, 2);
    assert.equal(oneAdultFood % 100, 0);
    assert.equal(familyFood % 100, 0);
    assert.ok(familyFood > oneAdultFood);
  });
});
