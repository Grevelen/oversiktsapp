import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  fmtPct,
  formatMoney,
  formatMonthLabel,
  periodLabel,
  setFormattingPreferences,
} from "../src/domain/formatters";
import {
  getCatalogTabs,
  normalizeTabForBudgetType,
} from "../src/domain/catalogs";
import { migrateAppData } from "../src/domain/migrations";
import { buildInsights } from "../src/domain/insightsEngine";
import {
  translateCategory,
  translateGoalCategory,
  translateSortOption,
  translateTab,
} from "../src/i18n/translations";
import type { AppData } from "../src/domain/types";

describe("i18n & multi-currency formatters", () => {
  it("formats NOK, EUR, USD, GBP across Norwegian and English locales", () => {
    assert.equal(formatMoney(12500, "NOK", "nb"), "12\u00a0500 kr");
    assert.equal(formatMoney(12500, "USD", "en"), "$12,500");
    assert.equal(formatMoney(12500, "EUR", "en"), "€12,500");
    assert.equal(formatMoney(-450, "GBP", "en"), "-£450");
    assert.equal(fmtPct(50, "nb"), "50 %");
    assert.equal(fmtPct(50, "en"), "50%");
    assert.equal(formatMonthLabel("2026-11", "nb"), "November 2026");
    assert.equal(formatMonthLabel("2026-11", "en"), "November 2026");
    assert.equal(formatMonthLabel("2026-05", "en"), "May 2026");
    assert.equal(periodLabel("once", "en"), "One-time");

    // Reset module defaults for other tests
    setFormattingPreferences("NOK", "nb");
  });

  it("translates tabs, goal categories, and built-in categories cleanly", () => {
    assert.equal(translateTab("Oversikt", "en"), "Overview");
    assert.equal(translateTab("Forsikringer", "en"), "Insurance");
    assert.equal(translateGoalCategory("Buffer", "en"), "Emergency fund");
    assert.equal(translateCategory("Mat og husholdning", "en"), "Food & household");
    assert.equal(translateCategory("Custom Label", "en"), "Custom Label");
    assert.equal(translateCategory("Bolig", "nb"), "Bolig");
  });

  it("provides dedicated 5-tab navigation, tab normalization, and goal/sort labels for business budgets", () => {
    assert.deepEqual(
      getCatalogTabs("personal").map((t) => t.name),
      ["Oversikt", "Budsjett", "Forsikringer", "Abonnement", "Sparing"],
    );
    assert.deepEqual(
      getCatalogTabs("business").map((t) => t.name),
      ["Oversikt", "Resultat", "Inntekter", "Avtaler", "Likviditet"],
    );

    assert.equal(normalizeTabForBudgetType("Budsjett", "business"), "Resultat");
    assert.equal(normalizeTabForBudgetType("Forsikringer", "business"), "Avtaler");
    assert.equal(normalizeTabForBudgetType("Abonnement", "business"), "Avtaler");
    assert.equal(normalizeTabForBudgetType("Sparing", "business"), "Likviditet");

    assert.equal(normalizeTabForBudgetType("Resultat", "personal"), "Budsjett");
    assert.equal(normalizeTabForBudgetType("Inntekter", "personal"), "Budsjett");
    assert.equal(normalizeTabForBudgetType("Avtaler", "personal"), "Abonnement");
    assert.equal(normalizeTabForBudgetType("Likviditet", "personal"), "Sparing");

    assert.equal(translateTab("Resultat", "en"), "Result");
    assert.equal(translateTab("Inntekter", "en"), "Revenue");
    assert.equal(translateTab("Avtaler", "en"), "Agreements");
    assert.equal(translateTab("Likviditet", "en"), "Liquidity");

    assert.equal(translateGoalCategory("Buffer", "nb", "business"), "Driftsbuffer");
    assert.equal(translateGoalCategory("Buffer", "en", "business"), "Operating reserve");
    assert.equal(translateGoalCategory("Sparekonto", "nb", "business"), "Skatt og MVA");
    assert.equal(
      translateGoalCategory("Sparekonto", "en", "business"),
      "Tax & VAT account",
    );
    assert.equal(translateGoalCategory("Sparemål", "nb", "business"), "Investering");
    assert.equal(translateGoalCategory("Pensjon", "en", "business"), "Pension (OTP)");

    assert.equal(
      translateSortOption("person-asc", "nb", "cost", "business"),
      "Avdeling / person: A–Å",
    );
    assert.equal(
      translateSortOption("person-asc", "en", "cost", "business"),
      "Dept / person: A–Z",
    );
  });

  it("migrates v8 currency and locale safely with NOK/nb defaults", () => {
    const defaults = migrateAppData({});
    assert.equal(defaults.dataVersion, 8);
    assert.equal(defaults.currency, "NOK");
    assert.equal(defaults.locale, "nb");

    const custom = migrateAppData({ currency: "EUR", locale: "en" });
    assert.equal(custom.currency, "EUR");
    assert.equal(custom.locale, "en");

    const invalid = migrateAppData({ currency: "BTC", locale: "fr" });
    assert.equal(invalid.currency, "NOK");
    assert.equal(invalid.locale, "nb");
  });
});

describe("month-aware & duplicate-aware insightsEngine", () => {
  it("ignores one-time expenses from other months and detects duplicate subscriptions", () => {
    const data: AppData = {
      dataVersion: 8,
      currency: "NOK",
      locale: "nb",
      onboardingComplete: true,
      people: [],
      incomes: [
        {
          id: "in1",
          category: "Arbeid",
          name: "Lønn",
          monthly: 50000,
        },
      ],
      expenses: [
        {
          id: "ex1",
          category: "Bolig",
          name: "Husleie",
          monthly: 12000,
        },
        {
          id: "ex-dec",
          category: "Transport",
          name: "Fly og hotell desember",
          monthly: 25000,
          registeredPeriod: "once",
          monthKey: "2026-12",
        },
      ],
      insurance: [
        {
          id: "i1",
          type: "Innboforsikring",
          provider: "If",
          monthly: 250,
          coverage: "",
          renewal: "",
        },
      ],
      subscriptions: [
        {
          id: "s1",
          name: "Spotify Premium",
          category: "Musikk",
          monthly: 129,
          renewal: "",
        },
        {
          id: "s2",
          name: "Spotify Student",
          category: "Musikk",
          monthly: 69,
          renewal: "",
        },
      ],
      goals: [],
    };

    const novInsights = buildInsights(
      data,
      { income: 50000, expense: 12448, saving: 0, left: 37552 },
      "2026-11",
      "nb",
    );

    const largest = novInsights.find((i) => i.id === "largest-expense");
    assert.ok(largest?.detail.includes("Husleie"));
    assert.ok(!largest?.detail.includes("Fly og hotell"));

    const dup = novInsights.find((i) => i.id === "duplicate-sub-spotify");
    assert.ok(dup);
    assert.ok(dup.title.includes("2× Spotify"));
  });
});
