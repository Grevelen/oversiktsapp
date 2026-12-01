import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateBudget } from "../src/domain/budgetEngine";
import { setFormattingPreferences } from "../src/domain/formatters";
import { migrateAppData } from "../src/domain/migrations";
import { buildOverviewDashboard } from "../src/domain/overviewCardsEngine";

describe("overviewCardsEngine", () => {
  it("builds tailored personal dashboard with pulse, buffer runway, loans, and duplicate alert", () => {
    setFormattingPreferences("NOK", "nb");
    const data = migrateAppData({
      onboardingComplete: true,
      budgetType: "personal",
      incomes: [
        { id: "i1", name: "Lønn", category: "Arbeid", monthly: 50000 },
      ],
      expenses: [
        {
          id: "e1",
          name: "Boliglån",
          category: "Bolig",
          monthly: 16000,
          interest: 9000,
          principal: 7000,
        },
        {
          id: "e2",
          name: "Mat og dagligvarer",
          category: "Mat og husholdning",
          monthly: 8000,
        },
        {
          id: "e3",
          name: "Studielån",
          category: "Gjeld",
          monthly: 4000,
        },
      ],
      insurance: [
        {
          id: "ins1",
          type: "Innboforsikring",
          provider: "Gjensidige",
          monthly: 400,
          coverage: "",
          renewal: "",
        },
      ],
      subscriptions: [
        {
          id: "s1",
          name: "Spotify Premium",
          category: "Lyd og musikk",
          monthly: 129,
          renewal: "",
        },
        {
          id: "s2",
          name: "Spotify Familie",
          category: "Lyd og musikk",
          monthly: 199,
          renewal: "",
        },
      ],
      goals: [
        {
          id: "g1",
          name: "Bufferkonto",
          category: "Buffer",
          saved: 90000,
          target: 120000,
          targetDate: "",
          monthly: 5000,
        },
        {
          id: "g2",
          name: "Indeksfond",
          category: "Fond",
          saved: 60000,
          target: 0,
          targetDate: "",
          monthly: 2500,
        },
      ],
    });

    const monthKey = "2026-12";
    const budget = calculateBudget(data, monthKey);
    const dashboard = buildOverviewDashboard({
      data,
      budget,
      monthKey,
      annual: false,
      personFilter: "all",
      locale: "nb",
    });

    assert.equal(dashboard.budgetType, "personal");
    assert.equal(dashboard.sectionTitle, "Økonomien din");
    assert.equal(dashboard.periodTag, "Per måned");
    assert.equal(dashboard.pulse.title, "Inntektsfordeling");
    assert.equal(dashboard.pulse.hasIncome, true);
    assert.equal(dashboard.pulse.badgeTone, "positive");
    assert.match(dashboard.pulse.badgeText, /Sparekvote 15 %/);

    assert.equal(dashboard.cards.length, 6);
    const byId = new Map(dashboard.cards.map((c) => [c.id, c]));

    // Fixed costs (16000 + 8000 + 4000 + 400 + 129 + 199 = 28728 -> 57% of 50000)
    const fixed = byId.get("fixed-costs");
    assert.ok(fixed);
    assert.match(fixed.sublabel, /57 % av inntekt/);

    // Saved capital (90000 + 60000 = 150000), buffer runway = 90000 / 28728 = 3.1 mnd
    const saved = byId.get("saved-capital");
    assert.ok(saved);
    assert.match(saved.value, /150\s?000 kr/);
    assert.match(saved.sublabel, /Buffer: 3,1 mnd/);

    // Top category = Bolig
    const topCat = byId.get("top-category");
    assert.ok(topCat);
    assert.match(topCat.sublabel, /Bolig/);

    // Adaptive 4th card = Loans & debt (Boliglån 16000 + Studielån 4000 = 20000 -> 40% of income)
    const loans = byId.get("loans-debt");
    assert.ok(loans);
    assert.match(loans.value, /20\s?000 kr/);
    assert.match(loans.sublabel, /40 % av inntekt/);

    // Duplicate subscription warning surfaced
    const subs = byId.get("subscriptions");
    assert.ok(subs);
    assert.equal(subs.tone, "warning");
    assert.match(subs.sublabel, /Mulig duplikat \(1\)/);
  });

  it("builds tailored business dashboard with operating margin, liquidity runway, payroll, and SaaS", () => {
    setFormattingPreferences("NOK", "nb");
    const data = migrateAppData({
      onboardingComplete: true,
      budgetType: "business",
      incomes: [
        {
          id: "i1",
          name: "Konsulentinntekter",
          category: "Salg og fakturering",
          monthly: 200000,
        },
      ],
      expenses: [
        {
          id: "e1",
          name: "Lønn til ansatte",
          category: "Lønn og personal",
          monthly: 90000,
        },
        {
          id: "e2",
          name: "Kontorleie",
          category: "Lokaler og drift",
          monthly: 25000,
        },
      ],
      insurance: [
        {
          id: "ins1",
          type: "Ansvarsforsikring",
          provider: "If",
          monthly: 2000,
          coverage: "",
          renewal: "",
        },
      ],
      subscriptions: [
        {
          id: "s1",
          name: "Fiken",
          category: "Regnskap og økonomi",
          monthly: 300,
          renewal: "",
        },
        {
          id: "s2",
          name: "Slack",
          category: "Kontor og samhandling",
          monthly: 1700,
          renewal: "",
        },
      ],
      goals: [
        {
          id: "g1",
          name: "Driftsbuffer",
          category: "Buffer",
          saved: 476000,
          target: 600000,
          targetDate: "",
          monthly: 20000,
        },
      ],
    });

    const monthKey = "2026-12";
    const budget = calculateBudget(data, monthKey);
    const dashboard = buildOverviewDashboard({
      data,
      budget,
      monthKey,
      annual: false,
      personFilter: "all",
      locale: "nb",
    });

    assert.equal(dashboard.budgetType, "business");
    assert.equal(dashboard.sectionTitle, "Bedriftens økonomi");
    assert.equal(dashboard.pulse.title, "Driftsmargin");
    // Operating profit = 200000 - (90000 + 25000 + 2000 + 2000) = 81000 -> 41% margin
    assert.equal(dashboard.pulse.badgeText, "41 %");
    assert.equal(dashboard.pulse.badgeTone, "positive");

    const byId = new Map(dashboard.cards.map((c) => [c.id, c]));

    // Liquidity runway: 476000 / 119000 = 4 mnd
    const liquidity = byId.get("liquidity-runway");
    assert.ok(liquidity);
    assert.equal(liquidity.label, "Likviditet og buffer");
    assert.match(liquidity.sublabel, /Dekker 4 mnd drift/);
    assert.equal(liquidity.tone, "positive");

    // Payroll card
    const payroll = byId.get("payroll");
    assert.ok(payroll);
    assert.match(payroll.value, /90\s?000 kr/);
    assert.match(payroll.sublabel, /45 % av omsetning/);

    // Software & SaaS card
    const saas = byId.get("subscriptions");
    assert.ok(saas);
    assert.equal(saas.label, "Programvare og SaaS");
    assert.match(saas.value, /2\s?000 kr/);
    assert.match(saas.sublabel, /2 tjenester/);
  });

  it("adapts business 4th card to COGS gross margin and supports English + annual mode", () => {
    setFormattingPreferences("USD", "en");
    const data = migrateAppData({
      onboardingComplete: true,
      budgetType: "business",
      currency: "USD",
      locale: "en",
      incomes: [
        {
          id: "i1",
          name: "Product sales",
          category: "Salg og fakturering",
          monthly: 10000,
        },
      ],
      expenses: [
        {
          id: "e1",
          name: "Inventory",
          category: "Varekostnad og innkjøp",
          monthly: 3500,
        },
      ],
    });

    const monthKey = "2026-12";
    const budget = calculateBudget(data, monthKey);
    const dashboard = buildOverviewDashboard({
      data,
      budget,
      monthKey,
      annual: true,
      personFilter: "all",
      locale: "en",
    });

    assert.equal(dashboard.sectionTitle, "Business finances");
    assert.equal(dashboard.periodTag, "Per year");
    assert.equal(dashboard.pulse.title, "Operating margin");

    const byId = new Map(dashboard.cards.map((c) => [c.id, c]));
    const cogs = byId.get("cogs");
    assert.ok(cogs);
    assert.equal(cogs.label, "Cost of goods");
    assert.equal(cogs.value, "$42,000");
    assert.equal(cogs.sublabel, "Gross margin 65%");
  });

  it("handles empty budgets gracefully without NaN or broken ratios", () => {
    setFormattingPreferences("NOK", "nb");
    const data = migrateAppData({
      onboardingComplete: true,
      budgetType: "personal",
    });

    const monthKey = "2026-12";
    const budget = calculateBudget(data, monthKey);
    const dashboard = buildOverviewDashboard({
      data,
      budget,
      monthKey,
      annual: false,
      personFilter: "all",
      locale: "nb",
    });

    assert.equal(dashboard.pulse.hasIncome, false);
    assert.equal(dashboard.pulse.action.type, "add");
    assert.equal(dashboard.cards.length, 6);
    for (const card of dashboard.cards) {
      assert.ok(!card.value.includes("NaN"));
      assert.ok(!card.sublabel.includes("NaN"));
    }
  });

  it("respects personFilter splits across cards", () => {
    setFormattingPreferences("NOK", "nb");
    const data = migrateAppData({
      onboardingComplete: true,
      budgetType: "personal",
      people: [
        { id: "p1", name: "Alex", color: "#0C624E" },
        { id: "p2", name: "Kim", color: "#2E5E8C" },
      ],
      incomes: [
        {
          id: "i1",
          name: "Lønn",
          category: "Arbeid",
          monthly: 40000,
          splits: [{ personId: "p1", share: 100 }],
        },
        {
          id: "i2",
          name: "Lønn",
          category: "Arbeid",
          monthly: 40000,
          splits: [{ personId: "p2", share: 100 }],
        },
      ],
      expenses: [
        {
          id: "e1",
          name: "Husleie",
          category: "Bolig",
          monthly: 20000,
          splits: [
            { personId: "p1", share: 50 },
            { personId: "p2", share: 50 },
          ],
        },
      ],
      goals: [
        {
          id: "g1",
          name: "Felles buffer",
          category: "Buffer",
          saved: 60000,
          target: 100000,
          targetDate: "",
          monthly: 4000,
          splits: [
            { personId: "p1", share: 50 },
            { personId: "p2", share: 50 },
          ],
        },
      ],
    });

    const monthKey = "2026-12";
    const budget = calculateBudget(data, monthKey, ["p1"]);
    const dashboard = buildOverviewDashboard({
      data,
      budget,
      monthKey,
      annual: false,
      personFilter: ["p1"],
      locale: "nb",
    });

    const byId = new Map(dashboard.cards.map((c) => [c.id, c]));
    // Alex has 50% of 60,000 = 30,000 saved, and 50% of 20,000 = 10,000 monthly expense -> 3 mnd buffer
    const saved = byId.get("saved-capital");
    assert.ok(saved);
    assert.match(saved.value, /30\s?000 kr/);
    assert.match(saved.sublabel, /Buffer: 3 mnd/);

    // Adaptive card falls back to Housing (no loans) -> 10,000 kr, 25% of 40,000 income
    const housing = byId.get("housing");
    assert.ok(housing);
    assert.match(housing.value, /10\s?000 kr/);
    assert.match(housing.sublabel, /25 % av inntekt/);
  });
});
