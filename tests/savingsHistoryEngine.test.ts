import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  buildCombinedSavingsHistory,
  calculateNetFromGross,
  calculateSavingsSuggestions,
  computeBalanceTrend,
  isTaxableIncomeCategory,
  normalizeBalanceHistory,
  removeBalanceSnapshot,
  upsertBalanceSnapshot,
} from "../src/domain/savingsHistoryEngine";
import {
  createOrUpdateItemGroup,
  normalizeItemGroups,
} from "../src/domain/groupingEngine";
import { migrateAppData } from "../src/domain/migrations";
import type { Goal } from "../src/domain/types";

describe("savingsHistoryEngine — balance snapshots & trends", () => {
  it("sorts snapshots chronologically and updates same-date entries without duplicating", () => {
    const first = upsertBalanceSnapshot(undefined, {
      date: "15.06.2026",
      amount: 25000,
    });
    assert.equal(first.history.length, 1);
    assert.equal(first.latestSaved, 25000);

    // Backfill an earlier historical date: latestSaved must remain the latest date's balance
    const backfilled = upsertBalanceSnapshot(first.history, {
      date: "01.01.2026",
      amount: 15000,
    });
    assert.equal(backfilled.history.length, 2);
    assert.equal(backfilled.history[0].date, "01.01.2026");
    assert.equal(backfilled.history[1].date, "15.06.2026");
    assert.equal(backfilled.latestSaved, 25000);

    // Update same date replaces instead of duplicating
    const updatedSameDate = upsertBalanceSnapshot(backfilled.history, {
      date: "15.06.2026",
      amount: 27500,
    });
    assert.equal(updatedSameDate.history.length, 2);
    assert.equal(updatedSameDate.latestSaved, 27500);
  });

  it("removes a snapshot and recalculates latestSaved from remaining entries", () => {
    const h1 = upsertBalanceSnapshot(undefined, {
      date: "01.01.2026",
      amount: 10000,
    }).history;
    const h2 = upsertBalanceSnapshot(h1, {
      date: "01.06.2026",
      amount: 18000,
    }).history;

    const latestId = h2[1].id;
    const afterRemove = removeBalanceSnapshot(h2, latestId, 18000);
    assert.equal(afterRemove.history?.length, 1);
    assert.equal(afterRemove.latestSaved, 10000);

    const afterRemoveAll = removeBalanceSnapshot(
      afterRemove.history,
      afterRemove.history![0].id,
      10000,
    );
    assert.equal(afterRemoveAll.history, undefined);
    assert.equal(afterRemoveAll.latestSaved, 10000);
  });

  it("computes positive and negative balance trends accurately", () => {
    assert.equal(
      computeBalanceTrend([{ id: "a", date: "01.01.2026", amount: 10000 }]),
      null,
    );

    const trend = computeBalanceTrend([
      { id: "b", date: "01.06.2026", amount: 30000 },
      { id: "a", date: "01.01.2026", amount: 20000 },
    ]);
    assert.ok(trend);
    assert.equal(trend.delta, 10000);
    assert.equal(trend.deltaPct, 50);
    assert.equal(trend.min, 20000);
    assert.equal(trend.max, 30000);
  });

  it("builds a combined step-forward timeline across multiple goals and shares", () => {
    const goals: { goal: Goal; share: number }[] = [
      {
        share: 100,
        goal: {
          id: "g1",
          name: "Buffer",
          target: 50000,
          saved: 40000,
          targetDate: "",
          category: "Buffer",
          monthly: 0,
          balanceHistory: [
            { id: "1", date: "01.01.2026", amount: 20000 },
            { id: "2", date: "01.06.2026", amount: 40000 },
          ],
        },
      },
      {
        share: 50,
        goal: {
          id: "g2",
          name: "Fond",
          target: 0,
          saved: 20000,
          targetDate: "",
          category: "Fond",
          monthly: 2000,
          balanceHistory: [
            { id: "3", date: "01.03.2026", amount: 10000 },
            { id: "4", date: "01.06.2026", amount: 20000 },
          ],
        },
      },
    ];

    const combined = buildCombinedSavingsHistory(goals);
    assert.equal(combined.length, 3);
    // 01.01: 20 000 + 0
    assert.equal(combined[0].date, "01.01.2026");
    assert.equal(combined[0].amount, 20000);
    // 01.03: 20 000 + 50% of 10 000 = 25 000
    assert.equal(combined[1].date, "01.03.2026");
    assert.equal(combined[1].amount, 25000);
    // 01.06: 40 000 + 50% of 20 000 = 50 000
    assert.equal(combined[2].date, "01.06.2026");
    assert.equal(combined[2].amount, 50000);
  });
});

describe("calculateNetFromGross — gross salary & tax rate", () => {
  it("computes net payout and tax withheld cleanly", () => {
    const res = calculateNetFromGross(60000, 32);
    assert.equal(res.net, 40800);
    assert.equal(res.taxAmount, 19200);
    assert.equal(res.clampedTaxRate, 32);
  });

  it("clamps tax rate safely to 0..100 and handles zero gross", () => {
    assert.equal(calculateNetFromGross(50000, -10).net, 50000);
    assert.equal(calculateNetFromGross(50000, 140).net, 0);
    assert.equal(calculateNetFromGross(0, 30).net, 0);
  });

  it("identifies taxable income categories and excludes tax-free ones", () => {
    assert.equal(isTaxableIncomeCategory("Lønn"), true);
    assert.equal(isTaxableIncomeCategory("Bonus"), true);
    assert.equal(isTaxableIncomeCategory("Foreldrepenger"), true);
    assert.equal(isTaxableIncomeCategory("Alderspensjon"), true);
    assert.equal(isTaxableIncomeCategory("Utbytte"), true);
    assert.equal(isTaxableIncomeCategory(undefined, "Fastlønn"), true);

    assert.equal(isTaxableIncomeCategory("Barnetrygd"), false);
    assert.equal(isTaxableIncomeCategory("Barnebidrag"), false);
    assert.equal(isTaxableIncomeCategory("Stipend"), false);
    assert.equal(isTaxableIncomeCategory("Studielån"), false);
    assert.equal(isTaxableIncomeCategory("Gave / arv"), false);
    assert.equal(isTaxableIncomeCategory("Skattepenger"), false);
    assert.equal(isTaxableIncomeCategory("Kjøregodtgjørelse / utlegg"), false);
    assert.equal(isTaxableIncomeCategory("Bostøtte"), false);
    assert.equal(isTaxableIncomeCategory(""), false);
  });
});

describe("calculateSavingsSuggestions — 0 kr/mo budget surplus suggestions", () => {
  it("returns empty when there is no surplus or goal is already reached", () => {
    assert.deepEqual(
      calculateSavingsSuggestions({
        remaining: 10000,
        hasTarget: true,
        monthlySurplus: 0,
      }),
      [],
    );
    assert.deepEqual(
      calculateSavingsSuggestions({
        remaining: 0,
        hasTarget: true,
        monthlySurplus: 8000,
      }),
      [],
    );
  });

  it("suggests affordable monthly amounts capped at remaining target and surplus", () => {
    const suggestions = calculateSavingsSuggestions({
      remaining: 10000,
      hasTarget: true,
      monthlySurplus: 6000,
    });
    assert.ok(suggestions.length >= 2 && suggestions.length <= 3);
    for (const s of suggestions) {
      assert.ok(s.monthly > 0 && s.monthly <= 6000);
      assert.equal(s.monthsToGoal, Math.ceil(10000 / s.monthly));
    }
  });

  it("includes target-date required monthly when it fits within surplus", () => {
    const suggestions = calculateSavingsSuggestions({
      remaining: 12000,
      hasTarget: true,
      monthlySurplus: 8000,
      requiredMonthly: 2000,
    });
    assert.ok(suggestions.some((s) => s.monthly === 2000));
  });
});

describe("ItemGroup custom icons & migrations", () => {
  it("preserves custom icons on linked groups and ignores invalid icons", () => {
    const groups = createOrUpdateItemGroup([], {
      scope: "insurance",
      name: "Boligpakke",
      icon: "home-outline",
      itemIds: ["ins-1", "ins-2"],
    });
    assert.equal(groups.length, 1);
    assert.equal(groups[0].icon, "home-outline");

    const normalized = normalizeItemGroups([
      ...groups,
      {
        id: "grp-bad",
        scope: "insurance",
        name: "Annet",
        icon: "not-a-valid-icon" as never,
        itemIds: ["ins-3", "ins-4"],
      },
    ]);
    assert.equal(normalized[0].icon, "home-outline");
    assert.equal(normalized[1].icon, undefined);
  });

  it("normalizes balanceHistory and grossAmount/taxRate during migrateAppData", () => {
    const migrated = migrateAppData({
      incomes: [
        {
          id: "inc-1",
          name: "Lønn",
          category: "Lønn",
          monthly: 40000,
          grossAmount: 58824,
          taxRate: 32,
        },
      ],
      goals: [
        {
          id: "g-1",
          name: "Buffer",
          target: 50000,
          saved: 40000,
          monthly: 0,
          category: "Buffer",
          targetDate: "",
          balanceHistory: [
            { id: "b2", date: "01.12.2026", amount: 40000 },
            { id: "b1", date: "01.06.2026", amount: 30000 },
            { id: "bad", date: "invalid", amount: 5000 },
          ],
        },
      ],
    });

    assert.equal(migrated.incomes[0].grossAmount, 58824);
    assert.equal(migrated.incomes[0].taxRate, 32);
    assert.equal(migrated.goals[0].balanceHistory?.length, 2);
    assert.equal(migrated.goals[0].balanceHistory?.[0].date, "01.06.2026");
    assert.equal(
      normalizeBalanceHistory([{ id: "x", date: "bad", amount: 100 }]),
      undefined,
    );
  });
});
