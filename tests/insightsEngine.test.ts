import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateBudget } from "../src/domain/budgetEngine";
import {
  buildInsights,
  getVisibleInsights,
} from "../src/domain/insightsEngine";
import { migrateAppData } from "../src/domain/migrations";

describe("insightsEngine", () => {
  it("returns no insights before onboarding is complete", () => {
    const data = migrateAppData({ onboardingComplete: false });
    const budget = calculateBudget(data);
    assert.deepEqual(buildInsights(data, budget), []);
  });

  it("prioritizes missing foundation data and negative budget first", () => {
    const data = migrateAppData({
      onboardingComplete: true,
      incomes: [{ id: "in1", name: "Lønn", category: "Lønn", monthly: 10000 }],
      expenses: [
        { id: "e1", name: "Husleie", category: "Bolig", monthly: 15000 },
      ],
    });
    const budget = calculateBudget(data);
    const insights = buildInsights(data, budget);

    // Every insight must include complete priority and reason fields
    for (const insight of insights) {
      assert.equal(typeof insight.priority, "number");
      assert.ok(insight.reason.length > 0);
    }

    const ids = insights.map((x) => x.id);
    assert.ok(ids.includes("subscription-missing"));
    assert.ok(ids.includes("insurance-missing"));
    assert.ok(ids.includes("negative-budget"));
    // Missing subscription/insurance come ahead of negative budget, which comes ahead of buffer-missing
    assert.ok(ids.indexOf("subscription-missing") < ids.indexOf("negative-budget"));
    assert.ok(ids.indexOf("negative-budget") < ids.indexOf("buffer-missing"));
    // Personal budgets never emit business-only insights
    assert.ok(!ids.some((id) => id.startsWith("business-")));
  });

  it("filters dismissed insights cleanly", () => {
    const data = migrateAppData({
      onboardingComplete: true,
      incomes: [{ id: "in1", name: "Lønn", category: "Lønn", monthly: 40000 }],
      expenses: [{ id: "e1", name: "Husleie", category: "Bolig", monthly: 10000 }],
      insurance: [
        {
          id: "i1",
          type: "Innbo",
          provider: "If",
          monthly: 200,
          coverage: "",
          renewal: "",
        },
      ],
      subscriptions: [
        {
          id: "s1",
          name: "Spotify",
          category: "Musikk",
          monthly: 129,
          renewal: "",
        },
      ],
      dismissedInsights: ["budget-surplus", "buffer-missing"],
    });
    const budget = calculateBudget(data);
    const visibleIds = getVisibleInsights(data, budget).map((x) => x.id);

    assert.ok(!visibleIds.includes("budget-surplus"));
    assert.ok(!visibleIds.includes("buffer-missing"));
    assert.ok(visibleIds.includes("largest-expense"));
  });

  it("scopes insights to active personFilter and annual period", () => {
    const data = migrateAppData({
      onboardingComplete: true,
      people: [
        { id: "p1", name: "Ola", color: "#0C624E" },
        { id: "p2", name: "Kari", color: "#2E5E8C" },
      ],
      incomes: [
        {
          id: "in1",
          name: "Lønn",
          category: "Lønn",
          monthly: 50000,
          splits: [{ personId: "p1", share: 100 }],
        },
        {
          id: "in2",
          name: "Lønn",
          category: "Lønn",
          monthly: 20000,
          splits: [{ personId: "p2", share: 100 }],
        },
      ],
      expenses: [
        {
          id: "e1",
          name: "Husleie",
          category: "Bolig",
          monthly: 10000,
          splits: [{ personId: "p1", share: 100 }],
        },
        {
          id: "e2",
          name: "Bil",
          category: "Transport",
          monthly: 25000,
          splits: [{ personId: "p2", share: 100 }],
        },
      ],
    });

    const kariBudget = calculateBudget(data, "2026-11", ["p2"]);
    const kariInsights = buildInsights(
      data,
      kariBudget,
      "2026-11",
      "nb",
      ["p2"],
      true,
    );
    const neg = kariInsights.find((x) => x.id === "negative-budget");
    assert.ok(neg);
    assert.ok(neg.detail.includes("/år"));
  });

  it("uses business-tailored copy for empty business budgets in nb and en", () => {
    const data = migrateAppData({
      onboardingComplete: true,
      budgetType: "business",
    });
    const budget = calculateBudget(data);
    const nbInsights = buildInsights(data, budget, "2026-11", "nb");
    const enInsights = buildInsights(data, budget, "2026-11", "en");

    assert.equal(
      nbInsights.find((x) => x.id === "income-missing")?.title,
      "Ingen driftsinntekter registrert",
    );
    assert.equal(
      nbInsights.find((x) => x.id === "buffer-missing")?.title,
      "Ingen driftsbuffer registrert",
    );
    assert.equal(
      enInsights.find((x) => x.id === "income-missing")?.title,
      "No revenue recorded",
    );
    assert.equal(
      enInsights.find((x) => x.id === "buffer-missing")?.title,
      "No operating reserve recorded",
    );
    // Tax check does not fire before revenue is recorded
    assert.ok(!nbInsights.some((x) => x.id === "business-tax-missing"));
  });

  it("builds operating margin, runway, fixed costs, payroll, department, and debt insights for business budgets", () => {
    const data = migrateAppData({
      onboardingComplete: true,
      budgetType: "business",
      people: [
        { id: "d1", name: "Drift", color: "#0C624E", kind: "department" },
        { id: "d2", name: "Salg", color: "#2E5E8C", kind: "department" },
      ],
      incomes: [
        {
          id: "in1",
          name: "Konsulentinntekter",
          category: "Salg og fakturering",
          monthly: 120000,
        },
        {
          id: "in2",
          name: "Abonnementsinntekter",
          category: "Salg og fakturering",
          monthly: 80000,
        },
      ],
      expenses: [
        {
          id: "e1",
          name: "Lønn til ansatte",
          category: "Lønn og personal",
          monthly: 80000,
          splits: [{ personId: "d1", share: 100 }],
        },
        {
          id: "e2",
          name: "Kontorleie",
          category: "Lokaler og drift",
          monthly: 15000,
          splits: [{ personId: "d2", share: 100 }],
        },
        {
          id: "e3",
          name: "Bedriftslån",
          category: "Gjeld",
          monthly: 10000,
        },
        {
          id: "e4",
          name: "MVA-oppgjør",
          category: "Skatt og avgifter",
          monthly: 20000,
        },
      ],
      insurance: [
        {
          id: "i1",
          type: "Ansvarsforsikring",
          provider: "If",
          monthly: 1500,
          coverage: "",
          renewal: "",
        },
      ],
      subscriptions: [
        {
          id: "s1",
          name: "Fiken",
          category: "Regnskap og økonomi",
          monthly: 500,
          renewal: "",
        },
      ],
      goals: [
        {
          id: "g1",
          name: "Driftsbuffer",
          category: "Buffer",
          target: 500000,
          saved: 400000,
          targetDate: "",
          monthly: 10000,
        },
      ],
    });

    const budget = calculateBudget(data, "2026-11");
    const insights = buildInsights(data, budget, "2026-11", "nb");
    const byId = new Map(insights.map((x) => [x.id, x]));

    // Tax is recorded -> no tax-missing warning
    assert.ok(!byId.has("business-tax-missing"));

    // Operating margin: (200000 - 127000) / 200000 = 36.5% -> 37% (positive)
    const margin = byId.get("business-operating-margin");
    assert.ok(margin);
    assert.equal(margin.kind, "positive");
    assert.ok(margin.title.includes("37 %"));

    // Runway: 400000 / 127000 = 3.1 months -> positive, replaces buffer-progress
    const runway = byId.get("business-runway");
    assert.ok(runway);
    assert.equal(runway.kind, "positive");
    assert.ok(runway.title.includes("3,1 mnd"));
    assert.ok(!byId.has("buffer-progress"));

    // Fixed costs: 127000 / 200000 = 64%
    const fixed = byId.get("business-fixed-costs");
    assert.ok(fixed);
    assert.ok(fixed.detail.includes("64 %"));

    // Payroll share: 80000 / 200000 = 40%
    const payroll = byId.get("business-payroll-share");
    assert.ok(payroll);
    assert.ok(payroll.detail.includes("40 %"));

    // Diversified 60/40 revenue -> no concentration warning
    assert.ok(!byId.has("business-income-concentration"));

    // Top department: Drift (80000 / 127000 = 63%)
    const topDept = byId.get("business-top-department");
    assert.ok(topDept);
    assert.equal(topDept.title, "Avdeling med høyest kostnad");
    assert.ok(topDept.detail.includes("Drift"));
    assert.ok(topDept.detail.includes("63 %"));

    // Business debt & subscriptions labels
    assert.equal(byId.get("debt-costs")?.title, "Finansiering og gjeld");
    assert.equal(
      byId.get("subscriptions-overview")?.title,
      "Abonnement og lisenser",
    );

    // Filtered to a single department hides whole-budget department comparison
    const deptBudget = calculateBudget(data, "2026-11", ["d1"]);
    const deptInsights = buildInsights(data, deptBudget, "2026-11", "nb", [
      "d1",
    ]);
    assert.ok(!deptInsights.some((x) => x.id === "business-top-department"));
  });

  it("detects missing tax/VAT accurately without false positives on Taxi", () => {
    const baseData = migrateAppData({
      onboardingComplete: true,
      budgetType: "business",
      incomes: [
        {
          id: "in1",
          name: "Tjenestesalg",
          category: "Salg og fakturering",
          monthly: 50000,
        },
      ],
      expenses: [
        {
          id: "e1",
          name: "Taxi til kundemøte",
          category: "Transport og reise",
          monthly: 1000,
        },
      ],
    });

    const missingTax = buildInsights(
      baseData,
      calculateBudget(baseData, "2026-11"),
      "2026-11",
      "nb",
    );
    assert.ok(missingTax.some((x) => x.id === "business-tax-missing"));

    // A tax reserve account in Sparing satisfies the tax check
    const withTaxGoal = migrateAppData({
      ...baseData,
      goals: [
        {
          id: "g1",
          name: "Skattetrekkskonto",
          category: "Sparekonto",
          target: 100000,
          saved: 20000,
          targetDate: "",
          monthly: 10000,
        },
      ],
    });
    const afterGoal = buildInsights(
      withTaxGoal,
      calculateBudget(withTaxGoal, "2026-11"),
      "2026-11",
      "nb",
    );
    assert.ok(!afterGoal.some((x) => x.id === "business-tax-missing"));

    // A one-time VAT expense in another month still satisfies the tax check
    const withOneTimeVat = migrateAppData({
      ...baseData,
      expenses: [
        ...baseData.expenses,
        {
          id: "e2",
          name: "MVA-oppgjør",
          category: "Skatt og avgifter",
          monthly: 25000,
          registeredPeriod: "once",
          monthKey: "2026-04",
        },
      ],
    });
    const afterVat = buildInsights(
      withOneTimeVat,
      calculateBudget(withOneTimeVat, "2026-11"),
      "2026-11",
      "nb",
    );
    assert.ok(!afterVat.some((x) => x.id === "business-tax-missing"));
  });

  it("flags revenue concentration, one-time revenue only, and omits operating margin on operating deficit", () => {
    const oneTimeData = migrateAppData({
      onboardingComplete: true,
      budgetType: "business",
      incomes: [
        {
          id: "in1",
          name: "Prosjektinntekter",
          category: "Salg og fakturering",
          monthly: 40000,
          registeredPeriod: "once",
          monthKey: "2026-11",
        },
      ],
      expenses: [
        {
          id: "e1",
          name: "Kontorleie",
          category: "Lokaler og drift",
          monthly: 50000,
        },
      ],
    });

    const insights = buildInsights(
      oneTimeData,
      calculateBudget(oneTimeData, "2026-11"),
      "2026-11",
      "en",
    );
    const ids = insights.map((x) => x.id);

    assert.ok(ids.includes("negative-budget"));
    assert.ok(!ids.includes("business-operating-margin"));
    assert.ok(ids.includes("business-income-concentration"));
    assert.ok(ids.includes("business-onetime-revenue"));
    assert.equal(
      insights.find((x) => x.id === "negative-budget")?.title,
      "Negative cash flow",
    );
    assert.equal(
      insights.find((x) => x.id === "business-income-concentration")?.title,
      "Single revenue source",
    );
  });

  it("flags high revenue concentration when top source is >= 75% and handles annual view", () => {
    const data = migrateAppData({
      onboardingComplete: true,
      budgetType: "business",
      incomes: [
        {
          id: "in1",
          name: "Konsulentinntekter",
          category: "Salg og fakturering",
          monthly: 90000,
        },
        {
          id: "in2",
          name: "Renteinntekter",
          category: "Finans og kapital",
          monthly: 10000,
        },
      ],
      expenses: [
        {
          id: "e1",
          name: "Kontorleie",
          category: "Lokaler og drift",
          monthly: 90000,
        },
      ],
    });

    const budget = calculateBudget(data, "2026-11");
    const annualInsights = buildInsights(
      data,
      budget,
      "2026-11",
      "nb",
      "all",
      true,
    );

    const conc = annualInsights.find(
      (x) => x.id === "business-income-concentration",
    );
    assert.ok(conc);
    assert.equal(conc.title, "Høy inntektskonsentrasjon");
    assert.ok(conc.detail.includes("90 %"));
    assert.ok(conc.detail.includes("/år"));

    // Operating margin is 10% (< 15%) -> observation
    const margin = annualInsights.find(
      (x) => x.id === "business-operating-margin",
    );
    assert.ok(margin);
    assert.equal(margin.kind, "observation");
    assert.ok(margin.title.includes("10 %"));
    assert.ok(margin.detail.includes("/år"));
  });
});
