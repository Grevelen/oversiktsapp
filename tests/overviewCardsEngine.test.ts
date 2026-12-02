import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateBudget } from "../src/domain/budgetEngine";
import { setFormattingPreferences } from "../src/domain/formatters";
import { migrateAppData } from "../src/domain/migrations";
import {
  buildOverviewDashboard,
  DEFAULT_OVERVIEW_CARDS,
  normalizeOverviewCards,
} from "../src/domain/overviewCardsEngine";

describe("overviewCardsEngine (full-width customizable sheets)", () => {
  it("renders the 4 default personal sheets: weekly spend, money leaks, goals on track, and proportional expense split", () => {
    setFormattingPreferences("NOK", "nb");
    const now = new Date(2026, 11, 1); // 01.12.2026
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
          monthly: 60000,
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
          name: "Boliglån",
          category: "Bolig",
          monthly: 20000,
          interest: 12000,
          principal: 8000,
        },
        {
          id: "e2",
          name: "Mat og dagligvarer",
          category: "Mat og husholdning",
          monthly: 10000,
        },
      ],
      insurance: [
        {
          id: "ins1",
          type: "Innboforsikring",
          provider: "Gjensidige",
          monthly: 500,
          coverage: "",
          renewal: "15.12.2026",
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
          saved: 92484,
          target: 120000,
          targetDate: "01.06.2027",
          monthly: 5000,
        },
        {
          id: "g2",
          name: "Ferietur",
          category: "Sparemål",
          saved: 5000,
          target: 35000,
          targetDate: "01.06.2027",
          monthly: 2000, // needs 5000/mo -> behind plan!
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
      now,
    });

    assert.equal(dashboard.budgetType, "personal");
    assert.equal(dashboard.sectionTitle, "Økonomien din");
    assert.deepEqual(dashboard.selectedIds, DEFAULT_OVERVIEW_CARDS.personal);
    assert.equal(dashboard.isCustomized, false);
    assert.equal(dashboard.cards.length, 4);

    // 1. Weekly surplus (non-advisory wording + Bento preview)
    const weekly = dashboard.cards[0];
    assert.equal(weekly.id, "weekly-safe-spend");
    assert.equal(weekly.title, "Per uke");
    assert.ok(weekly.bento.primary.length > 0);
    assert.equal(weekly.bento.primaryUnit, "/ uke");
    assert.ok(weekly.headline?.includes("/ uke"));
    assert.ok(weekly.headlineSub?.includes("per dag"));
    assert.equal(weekly.stackedBar?.length, 3);

    // 2. Top spending + duplicate notice
    const leaks = dashboard.cards[1];
    assert.equal(leaks.id, "money-leaks");
    assert.equal(leaks.title, "Største poster");
    assert.equal(leaks.bento.primary, "Bolig");
    assert.ok((leaks.bars?.length ?? 0) >= 2);
    assert.equal(leaks.callout?.tone, "warning");
    assert.match(leaks.callout?.text ?? "", /Mulig duplikat.*Spotify/);

    // 3. Goals on track (1 behind plan, buffer covers 3 months)
    const goals = dashboard.cards[2];
    assert.equal(goals.id, "goals-on-track");
    assert.equal(goals.title, "Sparing og mål");
    assert.equal(goals.badge?.tone, "warning");
    assert.match(goals.badge?.text ?? "", /1 bak plan/);
    assert.match(goals.headlineSub ?? "", /Buffer dekker 3 mnd/);

    // 4. Proportional expense split (60% Alex / 40% Kim)
    const split = dashboard.cards[3];
    assert.equal(split.id, "expense-split");
    assert.equal(split.title, "Fordeling");
    assert.equal(split.callout?.tone, "positive");
    assert.match(split.callout?.text ?? "", /Alex 60 %/);
    assert.match(split.callout?.text ?? "", /Kim 40 %/);

    // Solo personal budget swaps expense-split -> fixed-baseline automatically when not customized
    const soloData = migrateAppData({
      onboardingComplete: true,
      budgetType: "personal",
      people: [],
      incomes: [{ id: "i1", name: "Lønn", category: "Arbeid", monthly: 45000 }],
      expenses: [{ id: "e1", name: "Husleie", category: "Bolig", monthly: 14000 }],
    });
    const soloDash = buildOverviewDashboard({
      data: soloData,
      budget: calculateBudget(soloData, monthKey),
      monthKey,
      annual: false,
      personFilter: "all",
      locale: "nb",
      now,
    });
    assert.equal(soloDash.cards[3].id, "fixed-baseline");
  });

  it("renders the 4 default business sheets: result, break-even/runway, owner payout, and state money", () => {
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
          monthly: 70000,
        },
        {
          id: "e2",
          name: "Arbeidsgiveravgift",
          category: "Lønn og personal",
          monthly: 10000,
        },
        {
          id: "e3",
          name: "Kontorleie",
          category: "Lokaler og drift",
          monthly: 20000,
        },
        {
          id: "e4",
          name: "MVA-oppgjør",
          category: "Skatt og avgifter",
          monthly: 25000,
        },
      ],
      goals: [
        {
          id: "g1",
          name: "Driftsbuffer",
          category: "Buffer",
          saved: 500000,
          target: 600000,
          targetDate: "",
          monthly: 15000,
        },
        {
          id: "g2",
          name: "Skattetrekkskonto",
          category: "Sparekonto",
          saved: 120000,
          target: 0,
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
    assert.deepEqual(dashboard.selectedIds, DEFAULT_OVERVIEW_CARDS.business);
    assert.equal(dashboard.cards.length, 4);

    // 1. Result: 200000 - 125000 = 75000 (38% margin)
    const result = dashboard.cards[0];
    assert.equal(result.id, "business-result");
    assert.match(result.headline ?? "", /75\s?000 kr/);
    assert.equal(result.badge?.text, "38 % margin");

    // 2. Break-even & runway: fixed costs 125000, liquid reserves 620000 -> 5 mnd runway
    const breakEven = dashboard.cards[1];
    assert.equal(breakEven.id, "break-even-runway");
    assert.match(breakEven.headline ?? "", /125\s?000 kr/);
    assert.equal(breakEven.badge?.text, "Over nullpunkt");
    const runwayFact = breakEven.facts?.find((f) => f.key === "runway");
    assert.ok(runwayFact);
    assert.match(runwayFact.value, /5 mnd/);

    // 3. Owner payout: 200000 - 125000 - 35000 = 40000 kr/mnd
    const payout = dashboard.cards[2];
    assert.equal(payout.id, "owner-payout");
    assert.match(payout.headline ?? "", /40\s?000 kr/);
    assert.equal(payout.badge?.text, "20 % av omsetning");
    assert.equal(payout.actionLabel, "Åpne resultat");

    // 4. State money: Arbeidsgiveravgift (10000) + MVA-oppgjør (25000) + Skattetrekkskonto monthly (20000) = 55000 kr/mnd
    const state = dashboard.cards[3];
    assert.equal(state.id, "state-money");
    assert.match(state.headline ?? "", /55\s?000 kr/);
    const savedFact = state.facts?.find((f) => f.key === "state-saved");
    assert.ok(savedFact);
    assert.match(savedFact.value, /120\s?000 kr/);
    assert.deepEqual(state.secondaryAction, {
      label: "Likviditet",
      action: { type: "tab", tab: "Likviditet" },
    });

    // Optional business cards route directly to the unified Avtaler tab
    const bizCustom = migrateAppData({
      ...data,
      overviewCards: { business: ["software-saas", "upcoming-renewals"] },
    });
    const customDashboard = buildOverviewDashboard({
      data: bizCustom,
      budget,
      monthKey,
      annual: false,
      personFilter: "all",
      locale: "nb",
    });
    assert.deepEqual(customDashboard.cards[0].action, {
      type: "tab",
      tab: "Avtaler",
    });
    assert.deepEqual(customDashboard.cards[1].action, {
      type: "tab",
      tab: "Avtaler",
    });
  });

  it("supports custom card selection, ordering, optional sheets, and migration sanitization", () => {
    setFormattingPreferences("NOK", "nb");
    const now = new Date(2026, 11, 1);
    const migrated = migrateAppData({
      onboardingComplete: true,
      budgetType: "personal",
      overviewCards: {
        personal: [
          "loan-breakdown",
          "upcoming-renewals",
          "invalid-card-id" as never,
          "loan-breakdown", // duplicate should be stripped
        ],
      },
      incomes: [{ id: "i1", name: "Lønn", category: "Arbeid", monthly: 50000 }],
      expenses: [
        {
          id: "e1",
          name: "Boliglån",
          category: "Bolig",
          monthly: 15000,
          interest: 9000,
          principal: 6000,
        },
      ],
      insurance: [
        {
          id: "ins1",
          type: "Bilforsikring",
          provider: "If",
          monthly: 700,
          coverage: "",
          renewal: "10.12.2026",
        },
      ],
    });

    assert.deepEqual(migrated.overviewCards?.personal, [
      "loan-breakdown",
      "upcoming-renewals",
    ]);

    const budget = calculateBudget(migrated, "2026-12");
    const dashboard = buildOverviewDashboard({
      data: migrated,
      budget,
      monthKey: "2026-12",
      annual: false,
      personFilter: "all",
      locale: "nb",
      now,
    });

    assert.equal(dashboard.isCustomized, true);
    assert.deepEqual(
      dashboard.cards.map((c) => c.id),
      ["loan-breakdown", "upcoming-renewals"],
    );

    // Loan breakdown shows 60% interest / 40% principal stacked bar
    const loan = dashboard.cards[0];
    assert.equal(loan.stackedBar?.length, 2);
    assert.match(loan.stackedBar?.[0].valueText ?? "", /60 %/);
    assert.match(loan.stackedBar?.[1].valueText ?? "", /40 %/);

    // Upcoming renewals calculates days away deterministically (9 days)
    const renewals = dashboard.cards[1];
    assert.equal(renewals.badge?.text, "1 innen 30 dager");
    assert.equal(renewals.facts?.[0].value, "Om 9 d");

    // Malformed input returns undefined cleanly
    assert.equal(normalizeOverviewCards(null), undefined);
    assert.equal(normalizeOverviewCards({ personal: ["nope"] }), undefined);
  });

  it("handles empty budgets gracefully in both Norwegian and English without NaN", () => {
    setFormattingPreferences("USD", "en");
    const data = migrateAppData({
      onboardingComplete: true,
      budgetType: "business",
      currency: "USD",
      locale: "en",
    });

    const budget = calculateBudget(data, "2026-12");
    const dashboard = buildOverviewDashboard({
      data,
      budget,
      monthKey: "2026-12",
      annual: true,
      personFilter: "all",
      locale: "en",
    });

    assert.equal(dashboard.sectionTitle, "Business finances");
    assert.equal(dashboard.cards.length, 4);
    for (const card of dashboard.cards) {
      assert.ok(!(card.headline || "").includes("NaN"));
      assert.ok(!(card.headlineSub || "").includes("NaN"));
    }
  });
});
