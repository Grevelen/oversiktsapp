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
});
