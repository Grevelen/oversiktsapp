import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateBudget,
  calculateGoalMetrics,
  getIncomesForMonthFiltered,
} from "../src/domain/budgetEngine";
import { migrateAppData } from "../src/domain/migrations";

describe("budgetEngine", () => {
  it("aggregates income, manual expenses, insurances, subscriptions, and savings", () => {
    const data = migrateAppData({
      onboardingComplete: true,
      incomes: [{ id: "in1", name: "Lønn", category: "Lønn", monthly: 40000 }],
      expenses: [
        { id: "e1", name: "Boliglån", category: "Bolig", monthly: 15000 },
        { id: "e2", name: "Mat", category: "Mat og husholdning", monthly: 5000 },
      ],
      insurance: [
        {
          id: "i1",
          type: "Bilforsikring",
          provider: "Gjensidige",
          monthly: 1000,
          coverage: "",
          renewal: "",
        },
      ],
      subscriptions: [
        {
          id: "s1",
          name: "Altibox",
          category: "Internett",
          monthly: 800,
          renewal: "",
        },
      ],
      goals: [
        {
          id: "g1",
          name: "Buffer",
          category: "Buffer",
          monthly: 3000,
          saved: 20000,
          target: 50000,
          targetDate: "",
        },
        {
          id: "g2",
          name: "Passiv konto",
          category: "Fond",
          monthly: 0,
          saved: 10000,
          target: 0,
          targetDate: "",
        },
      ],
    });

    const summary = calculateBudget(data);
    assert.equal(summary.income, 40000);
    assert.equal(summary.expense, 21800);
    assert.equal(summary.saving, 3000);
    assert.equal(summary.left, 15200);
    assert.equal(summary.rows.length, 4);
    // Rows sorted descending by monthly cost
    assert.deepEqual(
      summary.rows.map((r) => r.name),
      ["Boliglån", "Mat", "Bilforsikring", "Altibox"],
    );
    // Only goals with monthly > 0 appear in savingRows
    assert.equal(summary.savingRows.length, 1);
    assert.equal(summary.savingRows[0].source, "saving");
  });

  it("computes goal forecast and target date plan accurately", () => {
    const metrics = calculateGoalMetrics(
      {
        id: "g1",
        name: "Ferietur",
        category: "Sparemål",
        target: 30000,
        saved: 10000,
        monthly: 2000,
        targetDate: "01.10.2027",
      },
      new Date(2026, 11, 1), // 01.12.2026 -> 10 months to 01.10.2027
    );

    assert.equal(metrics.pct, 33);
    assert.equal(metrics.remaining, 20000);
    assert.equal(metrics.months, 10);
    assert.equal(metrics.requiredMonthly, 2000);
    assert.match(metrics.planText, /Du ligger i rute/);
  });

  it("reports reached target when saved >= target", () => {
    const metrics = calculateGoalMetrics({
      id: "g2",
      name: "Buffer",
      category: "Buffer",
      target: 50000,
      saved: 55000,
      monthly: 1000,
      targetDate: "01.01.2028",
    });

    assert.equal(metrics.remaining, 0);
    assert.equal(metrics.forecast, "Målet er nådd");
    assert.equal(metrics.planText, "Målbeløpet er allerede nådd.");
  });

  it("isolates one-time items to their month and counts them once in annual totals", () => {
    const data = migrateAppData({
      onboardingComplete: true,
      incomes: [
        { id: "in1", name: "Lønn", category: "Lønn", monthly: 40000 },
        {
          id: "in2",
          name: "Kjøregodtgjørelse",
          category: "Kjøregodtgjørelse",
          monthly: 3400,
          registeredAmount: 3400,
          registeredPeriod: "once",
          monthKey: "2026-11",
          date: "15.11.2026",
        },
      ],
      expenses: [
        { id: "e1", name: "Husleie", category: "Bolig", monthly: 12000 },
        {
          id: "e2",
          name: "Hotell / overnatting",
          category: "Helse og fritid",
          monthly: 4800,
          registeredAmount: 4800,
          registeredPeriod: "once",
          monthKey: "2026-11",
          date: "20.11.2026",
        },
        {
          id: "e3",
          name: "Taxi",
          category: "Transport",
          monthly: 900,
          registeredAmount: 900,
          registeredPeriod: "once",
          monthKey: "2026-10",
          date: "05.10.2026",
        },
      ],
    });

    const nov = calculateBudget(data, "2026-11");
    assert.equal(nov.income, 43400);
    assert.equal(nov.oneTimeIncome, 3400);
    assert.equal(nov.expense, 16800);
    assert.equal(nov.oneTimeExpense, 4800);
    assert.equal(nov.left, 26600);
    // Annual 2026: 12*40000 + 3400 = 483400 income; 12*12000 + 4800 + 900 = 149700 expense
    assert.equal(nov.annual.income, 483400);
    assert.equal(nov.annual.expense, 149700);
    assert.equal(nov.annual.left, 333700);
    // annualRows includes all one-time expenses from 2026 (both Nov and Oct), while rows only has Nov
    assert.equal(nov.rows.length, 2);
    assert.equal(nov.annualRows.length, 3);
    assert.equal(
      getIncomesForMonthFiltered(data, "2026-12", "all", false).length,
      1,
    );
    assert.equal(
      getIncomesForMonthFiltered(data, "2026-12", "all", true).length,
      2,
    );

    // December has only recurring items (no Nov/Oct one-time items)
    const dec = calculateBudget(data, "2026-12");
    assert.equal(dec.income, 40000);
    assert.equal(dec.expense, 12000);
    assert.equal(dec.left, 28000);
  });

  it("shows all Felles items in every individual person budget alongside own & split items", () => {
    const data = migrateAppData({
      onboardingComplete: true,
      people: [
        { id: "p-henrik", name: "Henrik", color: "#0C624E" },
        { id: "p-sara", name: "Sara", color: "#2E5E8C" },
        { id: "p-marie", name: "Marie", color: "#95610F" },
      ],
      incomes: [
        {
          id: "in-h",
          name: "Lønn",
          category: "Lønn",
          monthly: 50000,
          splits: [{ personId: "p-henrik", share: 100 }],
        },
        {
          id: "in-s",
          name: "Lønn",
          category: "Lønn",
          monthly: 40000,
          splits: [{ personId: "p-sara", share: 100 }],
        },
        {
          id: "in-felles",
          name: "Barnetrygd",
          category: "Barnetrygd",
          monthly: 3500,
        },
      ],
      expenses: [
        {
          id: "e-felles",
          name: "Dagligvarer",
          category: "Mat og husholdning",
          monthly: 8000,
        },
        {
          id: "e-split",
          name: "Boliglån",
          category: "Bolig",
          monthly: 20000,
          splits: [
            { personId: "p-henrik", share: 50 },
            { personId: "p-sara", share: 50 },
          ],
        },
        {
          id: "e-marie",
          name: "Fotball",
          category: "Barn",
          monthly: 1500,
          splits: [{ personId: "p-marie", share: 100 }],
        },
      ],
      goals: [
        {
          id: "g-felles",
          name: "Buffer",
          category: "Buffer",
          monthly: 2000,
          saved: 10000,
          target: 50000,
          targetDate: "",
        },
      ],
    });

    // Henrik: 50k own + 3.5k Felles income = 53.5k; 10k split + 8k Felles expense = 18k; 2k Felles saving
    const henrik = calculateBudget(data, "2026-11", "p-henrik");
    assert.equal(henrik.income, 53500);
    assert.equal(henrik.expense, 18000);
    assert.equal(henrik.saving, 2000);
    assert.equal(henrik.left, 33500);
    assert.equal(henrik.rows.length, 2);
    assert.equal(
      getIncomesForMonthFiltered(data, "2026-11", "p-henrik").length,
      2,
    );

    // Marie: 3.5k Felles income; 1.5k own + 8k Felles expense = 9.5k; 2k Felles saving
    const marie = calculateBudget(data, "2026-11", "p-marie");
    assert.equal(marie.income, 3500);
    assert.equal(marie.expense, 9500);
    assert.equal(marie.saving, 2000);
    assert.equal(marie.rows.length, 2);

    // Shared only: 3.5k Felles income, 8k Felles expense, 2k Felles saving
    const shared = calculateBudget(data, "2026-11", "shared");
    assert.equal(shared.income, 3500);
    assert.equal(shared.expense, 8000);
    assert.equal(shared.saving, 2000);
    assert.equal(shared.rows.length, 1);
  });
});
