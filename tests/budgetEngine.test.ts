import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateBudget,
  calculateGoalMetrics,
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
});
