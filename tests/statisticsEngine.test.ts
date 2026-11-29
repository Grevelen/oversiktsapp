import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeStatistics,
  findDuplicateSubscriptions,
  formatFilteredShareHint,
  getBudgetShareForPerson,
  getPersonSortKey,
  getShareForFilter,
  isSharedItem,
  resolveItemShares,
} from "../src/domain/statisticsEngine";
import type { AppData, Person, Subscription } from "../src/domain/types";

const PEOPLE: Person[] = [
  { id: "p-henrik", name: "Henrik", color: "#0C624E" },
  { id: "p-sara", name: "Sara", color: "#2E5E8C" },
  { id: "p-marie", name: "Marie", color: "#95610F" },
  { id: "p-sonja", name: "Sonja", color: "#A8453C" },
];

const VALID_IDS = new Set(PEOPLE.map((p) => p.id));

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    dataVersion: 7,
    onboardingComplete: true,
    people: PEOPLE,
    incomes: [],
    expenses: [],
    insurance: [],
    subscriptions: [],
    goals: [],
    dismissedInsights: [],
    ...overrides,
  };
}

describe("resolveItemShares & getShareForFilter", () => {
  it("routes unassigned or invalid-only splits to Felles (100%)", () => {
    assert.deepEqual(resolveItemShares(undefined, VALID_IDS), [
      { bucketId: "shared", share: 100, isSharedSplit: false },
    ]);
    assert.deepEqual(
      resolveItemShares([{ personId: "deleted-id", share: 100 }], VALID_IDS),
      [{ bucketId: "shared", share: 100, isSharedSplit: false }],
    );
  });

  it("handles solo and multi-person splits without double counting", () => {
    const solo = resolveItemShares(
      [{ personId: "p-sara", share: 100 }],
      VALID_IDS,
    );
    assert.deepEqual(solo, [
      { bucketId: "p-sara", share: 100, isSharedSplit: false },
    ]);

    const split = resolveItemShares(
      [
        { personId: "p-henrik", share: 60 },
        { personId: "p-sara", share: 40 },
      ],
      VALID_IDS,
    );
    assert.deepEqual(split, [
      { bucketId: "p-henrik", share: 60, isSharedSplit: true },
      { bucketId: "p-sara", share: 40, isSharedSplit: true },
    ]);
    assert.equal(
      split.reduce((acc, s) => acc + s.share, 0),
      100,
    );
  });

  it("computes exact share for all, shared, and specific person filters", () => {
    const split = [
      { personId: "p-henrik", share: 50 },
      { personId: "p-sara", share: 50 },
    ];
    assert.equal(getShareForFilter(split, "all", VALID_IDS), 100);
    assert.equal(getShareForFilter(split, "shared", VALID_IDS), 0);
    assert.equal(getShareForFilter(split, "p-henrik", VALID_IDS), 50);
    assert.equal(getShareForFilter(split, "p-marie", VALID_IDS), 0);
    assert.equal(getShareForFilter(undefined, "shared", VALID_IDS), 100);
    assert.equal(getShareForFilter(undefined, "p-henrik", VALID_IDS), 0);
  });

  it("formats filtered share hints only for partial shares", () => {
    assert.equal(formatFilteredShareHint(100, "10 000 kr"), "");
    assert.equal(formatFilteredShareHint(50, "10 000 kr"), "50 % av 10 000 kr");
  });
});

describe("getPersonSortKey", () => {
  it("sorts assigned people alphabetically and places Felles last", () => {
    const keyHenrik = getPersonSortKey(
      [{ personId: "p-henrik", share: 100 }],
      PEOPLE,
    );
    const keySara = getPersonSortKey(
      [{ personId: "p-sara", share: 100 }],
      PEOPLE,
    );
    const keyFelles = getPersonSortKey(undefined, PEOPLE);

    assert.equal(keyHenrik, "Henrik");
    assert.equal(keySara, "Sara");
    assert.ok(keyHenrik.localeCompare(keySara, "nb") < 0);
    assert.ok(keySara.localeCompare(keyFelles, "nb") < 0);
  });
});

describe("findDuplicateSubscriptions", () => {
  it("detects duplicate services across people and plan variants", () => {
    const subs: Subscription[] = [
      {
        id: "s1",
        name: "Spotify Henrik",
        category: "Musikk",
        monthly: 129,
        renewal: "",
        splits: [{ personId: "p-henrik", share: 100 }],
      },
      {
        id: "s2",
        name: "Spotify Student",
        category: "Musikk",
        monthly: 69,
        renewal: "",
        splits: [{ personId: "p-marie", share: 100 }],
      },
      {
        id: "s3",
        name: "Spotify Premium",
        category: "Musikk",
        monthly: 129,
        renewal: "",
        splits: [{ personId: "p-sonja", share: 100 }],
      },
      {
        id: "s4",
        name: "Spotify",
        category: "Musikk",
        monthly: 129,
        renewal: "",
        splits: [{ personId: "p-sara", share: 100 }],
      },
      {
        id: "s5",
        name: "Netflix Standard",
        category: "Strømming",
        monthly: 159,
        renewal: "",
      },
    ];

    const dups = findDuplicateSubscriptions(subs, PEOPLE);
    assert.equal(dups.length, 1);
    assert.equal(dups[0].displayName, "Spotify");
    assert.equal(dups[0].count, 4);
    assert.equal(dups[0].monthlyTotal, 456);
    assert.equal(dups[0].annualTotal, 456 * 12);
  });
});

describe("computeStatistics", () => {
  it("preserves conservation invariant across people and Felles with zero double-counting", () => {
    const data = makeData({
      incomes: [
        {
          id: "in1",
          category: "Arbeid",
          name: "Lønn",
          monthly: 50000,
          origin: "Jobb A",
          date: "01.11.2026",
          splits: [{ personId: "p-henrik", share: 100 }],
        },
        {
          id: "in2",
          category: "Arbeid",
          name: "Lønn",
          monthly: 40000,
          origin: "Jobb B",
          date: "01.11.2026",
          splits: [{ personId: "p-sara", share: 100 }],
        },
      ],
      expenses: [
        {
          id: "ex1",
          category: "Bolig",
          name: "Boliglån",
          monthly: 20000,
          origin: "",
          date: "01.11.2026",
          splits: [
            { personId: "p-henrik", share: 50 },
            { personId: "p-sara", share: 50 },
          ],
        },
        {
          id: "ex2",
          category: "Mat og husholdning",
          name: "Dagligvarer",
          monthly: 8000,
          origin: "",
          date: "01.11.2026",
        },
        {
          id: "ex3",
          category: "Barn",
          name: "Fotball og fritid",
          monthly: 4000,
          origin: "",
          date: "01.11.2026",
          splits: [{ personId: "p-marie", share: 100 }],
        },
        {
          id: "ex4",
          category: "Barn",
          name: "Ridekurs og utstyr",
          monthly: 5000,
          origin: "",
          date: "01.11.2026",
          splits: [{ personId: "p-sonja", share: 100 }],
        },
      ],
      insurance: [
        {
          id: "i1",
          type: "Innboforsikring",
          provider: "Gjensidige",
          monthly: 300,
          coverage: "",
          renewal: "",
        },
      ],
      subscriptions: [
        {
          id: "s1",
          name: "Spotify Marie",
          category: "Musikk",
          monthly: 129,
          renewal: "",
          splits: [{ personId: "p-marie", share: 100 }],
        },
        {
          id: "s2",
          name: "Spotify Sonja",
          category: "Musikk",
          monthly: 129,
          renewal: "",
          splits: [{ personId: "p-sonja", share: 100 }],
        },
      ],
      goals: [
        {
          id: "g1",
          name: "Buffer",
          target: 100000,
          saved: 20000,
          monthly: 5000,
          targetDate: "",
          category: "Buffer",
        },
      ],
    });

    const stats = computeStatistics(data, "2026-11", false, "all");

    const sumPeopleExpense = stats.peopleBreakdown.reduce(
      (acc, p) => acc + p.totalExpense,
      0,
    );
    const sumPeopleIncome = stats.peopleBreakdown.reduce(
      (acc, p) => acc + p.totalIncome,
      0,
    );
    const sumPeopleSaving = stats.peopleBreakdown.reduce(
      (acc, p) => acc + p.totalSaving,
      0,
    );

    assert.equal(stats.income, 90000);
    assert.equal(stats.expense, 37558);
    assert.equal(stats.saving, 5000);
    assert.equal(sumPeopleExpense, stats.expense);
    assert.equal(sumPeopleIncome, stats.income);
    assert.equal(sumPeopleSaving, stats.saving);

    const marie = stats.peopleBreakdown.find((p) => p.id === "p-marie");
    const sonja = stats.peopleBreakdown.find((p) => p.id === "p-sonja");
    const henrik = stats.peopleBreakdown.find((p) => p.id === "p-henrik");

    assert.equal(marie?.totalExpense, 4129);
    assert.equal(sonja?.totalExpense, 5129);
    assert.equal(henrik?.directExpense, 0);
    assert.equal(henrik?.sharedExpense, 10000);
    assert.equal(stats.duplicates.length, 1);
    assert.equal(stats.duplicates[0].count, 2);
  });

  it("handles one-time items accurately for monthly vs annual and scopes by personFilter", () => {
    const data = makeData({
      expenses: [
        {
          id: "ex-rec",
          category: "Bolig",
          name: "Strøm",
          monthly: 2000,
          origin: "",
          date: "01.11.2026",
          splits: [
            { personId: "p-henrik", share: 50 },
            { personId: "p-sara", share: 50 },
          ],
        },
        {
          id: "ex-once-nov",
          category: "Transport",
          name: "Taxi på reise",
          monthly: 1500,
          registeredAmount: 1500,
          registeredPeriod: "once",
          monthKey: "2026-11",
          origin: "",
          date: "14.11.2026",
          splits: [{ personId: "p-henrik", share: 100 }],
        },
        {
          id: "ex-once-dec",
          category: "Transport",
          name: "Hotell desember",
          monthly: 3000,
          registeredAmount: 3000,
          registeredPeriod: "once",
          monthKey: "2026-12",
          origin: "",
          date: "10.12.2026",
          splits: [{ personId: "p-henrik", share: 100 }],
        },
      ],
    });

    const novHenrik = computeStatistics(data, "2026-11", false, "p-henrik");
    assert.equal(novHenrik.expense, 1000 + 1500);

    const yearHenrik = computeStatistics(data, "2026-11", true, "p-henrik");
    // 1000 * 12 (half of recurring Strøm) + 1500 (Nov once) + 3000 (Dec once)
    assert.equal(yearHenrik.expense, 12000 + 1500 + 3000);
  });

  it("includes Felles items at 100% when filtering Statistics by a person while keeping peopleBreakdown conservation", () => {
    const data = makeData({
      expenses: [
        {
          id: "ex-felles",
          category: "Mat og husholdning",
          name: "Dagligvarer",
          monthly: 6000,
          origin: "",
          date: "01.11.2026",
        },
        {
          id: "ex-henrik",
          category: "Transport",
          name: "Drivstoff",
          monthly: 2000,
          origin: "",
          date: "01.11.2026",
          splits: [{ personId: "p-henrik", share: 100 }],
        },
        {
          id: "ex-sara",
          category: "Transport",
          name: "Busskort",
          monthly: 900,
          origin: "",
          date: "01.11.2026",
          splits: [{ personId: "p-sara", share: 100 }],
        },
      ],
    });

    const henrikStats = computeStatistics(data, "2026-11", false, "p-henrik");
    // Henrik sees own (2000) + 100% of Felles (6000) = 8000, matching Overview/Budget
    assert.equal(henrikStats.expense, 8000);

    const allStats = computeStatistics(data, "2026-11", false, "all");
    // Card 3 peopleBreakdown keeps strict zero-double-counting conservation
    const sumBreakdown = allStats.peopleBreakdown.reduce(
      (sum, row) => sum + row.totalExpense,
      0,
    );
    assert.equal(sumBreakdown, allStats.expense);
    assert.equal(allStats.expense, 8900);
  });
});

describe("getBudgetShareForPerson & isSharedItem", () => {
  it("includes Felles items at 100% in every individual person budget", () => {
    assert.equal(isSharedItem(undefined, VALID_IDS), true);
    assert.equal(
      isSharedItem([{ personId: "removed-id", share: 100 }], VALID_IDS),
      true,
    );
    assert.equal(
      isSharedItem([{ personId: "p-henrik", share: 100 }], VALID_IDS),
      false,
    );

    assert.equal(getBudgetShareForPerson(undefined, "all", VALID_IDS), 100);
    assert.equal(getBudgetShareForPerson(undefined, "shared", VALID_IDS), 100);
    assert.equal(
      getBudgetShareForPerson(undefined, "p-henrik", VALID_IDS),
      100,
    );
    assert.equal(getBudgetShareForPerson(undefined, "p-sara", VALID_IDS), 100);
    assert.equal(getBudgetShareForPerson(undefined, "p-marie", VALID_IDS), 100);
    assert.equal(getBudgetShareForPerson(undefined, "p-sonja", VALID_IDS), 100);
  });

  it("allocates split and solo items only to their assigned people", () => {
    const split = [
      { personId: "p-henrik", share: 60 },
      { personId: "p-sara", share: 40 },
    ];
    assert.equal(getBudgetShareForPerson(split, "all", VALID_IDS), 100);
    assert.equal(getBudgetShareForPerson(split, "shared", VALID_IDS), 0);
    assert.equal(getBudgetShareForPerson(split, "p-henrik", VALID_IDS), 60);
    assert.equal(getBudgetShareForPerson(split, "p-sara", VALID_IDS), 40);
    assert.equal(getBudgetShareForPerson(split, "p-marie", VALID_IDS), 0);

    const soloMarie = [{ personId: "p-marie", share: 100 }];
    assert.equal(getBudgetShareForPerson(soloMarie, "p-marie", VALID_IDS), 100);
    assert.equal(getBudgetShareForPerson(soloMarie, "p-henrik", VALID_IDS), 0);
    assert.equal(getBudgetShareForPerson(soloMarie, "shared", VALID_IDS), 0);
  });
});
