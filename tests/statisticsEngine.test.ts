import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { setFormattingPreferences } from "../src/domain/formatters";
import {
  computeStatistics,
  findDuplicateSubscriptions,
  formatFilteredShareHint,
  getBudgetShareForPerson,
  getPersonSortKey,
  getShareForFilter,
  isSharedItem,
  resolveItemShares,
  sanitizePersonFilter,
  togglePersonFilterBucket,
} from "../src/domain/statisticsEngine";
import type { AppData, Person, Subscription } from "../src/domain/types";

const PEOPLE: Person[] = [
  { id: "p-ola", name: "Ola", color: "#0C624E" },
  { id: "p-sara", name: "Sara", color: "#2E5E8C" },
  { id: "p-emma", name: "Emma", color: "#95610F" },
  { id: "p-liam", name: "Liam", color: "#A8453C" },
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
        { personId: "p-ola", share: 60 },
        { personId: "p-sara", share: 40 },
      ],
      VALID_IDS,
    );
    assert.deepEqual(split, [
      { bucketId: "p-ola", share: 60, isSharedSplit: true },
      { bucketId: "p-sara", share: 40, isSharedSplit: true },
    ]);
    assert.equal(
      split.reduce((acc, s) => acc + s.share, 0),
      100,
    );
  });

  it("computes exact share for all, shared, single, and multi-select person filters", () => {
    const split = [
      { personId: "p-ola", share: 50 },
      { personId: "p-sara", share: 50 },
    ];
    assert.equal(getShareForFilter(split, "all", VALID_IDS), 100);
    assert.equal(getShareForFilter(split, ["shared"], VALID_IDS), 0);
    assert.equal(getShareForFilter(split, ["p-ola"], VALID_IDS), 50);
    assert.equal(getShareForFilter(split, ["p-ola", "p-sara"], VALID_IDS), 100);
    assert.equal(getShareForFilter(split, ["p-emma"], VALID_IDS), 0);
    assert.equal(getShareForFilter(undefined, ["shared"], VALID_IDS), 100);
    assert.equal(getShareForFilter(undefined, ["p-ola"], VALID_IDS), 0);
    assert.equal(getShareForFilter(undefined, ["shared", "p-ola"], VALID_IDS), 100);
  });

  it("toggles and sanitizes multi-select PersonFilter cleanly", () => {
    let f = togglePersonFilterBucket("all", "p-ola");
    assert.deepEqual(f, ["p-ola"]);
    f = togglePersonFilterBucket(f, "p-sara");
    assert.deepEqual(f, ["p-ola", "p-sara"]);
    f = togglePersonFilterBucket(f, "shared");
    assert.deepEqual(f, ["p-ola", "p-sara", "shared"]);
    f = togglePersonFilterBucket(f, "p-ola");
    assert.deepEqual(f, ["p-sara", "shared"]);
    f = togglePersonFilterBucket(f, "p-sara");
    assert.deepEqual(f, ["shared"]);
    f = togglePersonFilterBucket(f, "shared");
    assert.equal(f, "all");

    assert.deepEqual(
      sanitizePersonFilter(["p-ola", "removed-id", "shared"], VALID_IDS),
      ["p-ola", "shared"],
    );
    assert.equal(sanitizePersonFilter(["removed-id"], VALID_IDS), "all");
    assert.equal(sanitizePersonFilter(["shared"], new Set()), "all");
  });

  it("formats filtered share hints only for partial shares", () => {
    assert.equal(formatFilteredShareHint(100, "10 000 kr"), "");
    assert.equal(formatFilteredShareHint(50, "10 000 kr"), "50 % av 10 000 kr");
  });
});

describe("getPersonSortKey", () => {
  it("sorts assigned people alphabetically and places Felles last", () => {
    const keyOla = getPersonSortKey(
      [{ personId: "p-ola", share: 100 }],
      PEOPLE,
    );
    const keySara = getPersonSortKey(
      [{ personId: "p-sara", share: 100 }],
      PEOPLE,
    );
    const keyFelles = getPersonSortKey(undefined, PEOPLE);

    assert.equal(keyOla, "Ola");
    assert.equal(keySara, "Sara");
    assert.ok(keyOla.localeCompare(keySara, "nb") < 0);
    assert.ok(keySara.localeCompare(keyFelles, "nb") < 0);
  });
});

describe("findDuplicateSubscriptions", () => {
  it("detects duplicate services across people and plan variants", () => {
    const subs: Subscription[] = [
      {
        id: "s1",
        name: "Spotify Ola",
        category: "Musikk",
        monthly: 129,
        renewal: "",
        splits: [{ personId: "p-ola", share: 100 }],
      },
      {
        id: "s2",
        name: "Spotify Student",
        category: "Musikk",
        monthly: 69,
        renewal: "",
        splits: [{ personId: "p-emma", share: 100 }],
      },
      {
        id: "s3",
        name: "Spotify Premium",
        category: "Musikk",
        monthly: 129,
        renewal: "",
        splits: [{ personId: "p-liam", share: 100 }],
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
          splits: [{ personId: "p-ola", share: 100 }],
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
            { personId: "p-ola", share: 50 },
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
          splits: [{ personId: "p-emma", share: 100 }],
        },
        {
          id: "ex4",
          category: "Barn",
          name: "Ridekurs og utstyr",
          monthly: 5000,
          origin: "",
          date: "01.11.2026",
          splits: [{ personId: "p-liam", share: 100 }],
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
          name: "Spotify Emma",
          category: "Musikk",
          monthly: 129,
          renewal: "",
          splits: [{ personId: "p-emma", share: 100 }],
        },
        {
          id: "s2",
          name: "Spotify Liam",
          category: "Musikk",
          monthly: 129,
          renewal: "",
          splits: [{ personId: "p-liam", share: 100 }],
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

    const emma = stats.peopleBreakdown.find((p) => p.id === "p-emma");
    const liam = stats.peopleBreakdown.find((p) => p.id === "p-liam");
    const ola = stats.peopleBreakdown.find((p) => p.id === "p-ola");

    assert.equal(emma?.totalExpense, 4129);
    assert.equal(liam?.totalExpense, 5129);
    assert.equal(ola?.directExpense, 0);
    assert.equal(ola?.sharedExpense, 10000);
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
            { personId: "p-ola", share: 50 },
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
          splits: [{ personId: "p-ola", share: 100 }],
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
          splits: [{ personId: "p-ola", share: 100 }],
        },
      ],
    });

    const novOla = computeStatistics(data, "2026-11", false, ["p-ola"]);
    assert.equal(novOla.expense, 1000 + 1500);

    const yearOla = computeStatistics(data, "2026-11", true, ["p-ola"]);
    // 1000 * 12 (half of recurring Strøm) + 1500 (Nov once) + 3000 (Dec once)
    assert.equal(yearOla.expense, 12000 + 1500 + 3000);
  });

  it("filters Statistics exclusively to selected people/shared buckets while keeping peopleBreakdown conservation", () => {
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
          id: "ex-ola",
          category: "Transport",
          name: "Drivstoff",
          monthly: 2000,
          origin: "",
          date: "01.11.2026",
          splits: [{ personId: "p-ola", share: 100 }],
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

    const olaStats = computeStatistics(data, "2026-11", false, ["p-ola"]);
    // Ola alone sees ONLY own assigned items (2000) — Felles is excluded unless selected
    assert.equal(olaStats.expense, 2000);

    const olaAndSaraStats = computeStatistics(data, "2026-11", false, [
      "p-ola",
      "p-sara",
    ]);
    assert.equal(olaAndSaraStats.expense, 2900);

    const olaAndSharedStats = computeStatistics(data, "2026-11", false, [
      "shared",
      "p-ola",
    ]);
    assert.equal(olaAndSharedStats.expense, 8000);

    const allStats = computeStatistics(data, "2026-11", false, "all");
    // Card 3 peopleBreakdown keeps strict zero-double-counting conservation
    const sumBreakdown = allStats.peopleBreakdown.reduce(
      (sum, row) => sum + row.totalExpense,
      0,
    );
    assert.equal(sumBreakdown, allStats.expense);
    assert.equal(allStats.expense, 8900);
  });

  it("uses business-specific revenue, operating cost, and reserve wording in computeStatistics", () => {
    setFormattingPreferences("NOK", "nb");
    const bizData = makeData({
      budgetType: "business",
      incomes: [
        {
          id: "inc-biz",
          category: "Salg og fakturering",
          name: "Konsulentoppdrag",
          monthly: 100000,
        },
      ],
      expenses: [
        {
          id: "exp-biz",
          category: "Lokaler og drift",
          name: "Kontorleie",
          monthly: 40000,
        },
      ],
      goals: [
        {
          id: "goal-biz",
          category: "Sparekonto",
          name: "Skattetrekkskonto",
          saved: 50000,
          target: 0,
          targetDate: "",
          monthly: 20000,
        },
      ],
    });

    const statsNb = computeStatistics(bizData, "2026-11", false, "all");
    assert.match(statsNb.incomeSentence, /40 % går til driftskostnader/);
    assert.match(statsNb.incomeSentence, /20 % til avsetninger/);
    assert.match(statsNb.incomeSentence, /40 % er fritt overskudd/);

    setFormattingPreferences("NOK", "en");
    const statsEn = computeStatistics(bizData, "2026-11", false, "all");
    assert.match(statsEn.incomeSentence, /40% goes to operating costs/);
    assert.match(statsEn.incomeSentence, /20% to reserves/);
    assert.match(statsEn.incomeSentence, /40% is net surplus/);

    setFormattingPreferences("NOK", "nb");
  });

  it("tracks interest cost and principal wealth separately from usable savings equity", () => {
    const data = makeData({
      incomes: [
        {
          id: "in1",
          category: "Lønn",
          name: "Lønn",
          monthly: 60000,
        },
      ],
      expenses: [
        {
          id: "ex-loan",
          category: "Bolig",
          name: "Boliglån",
          monthly: 20000,
          interest: 9000,
          principal: 11000,
          splits: [
            { personId: "p-ola", share: 50 },
            { personId: "p-sara", share: 50 },
          ],
        },
        {
          id: "ex-food",
          category: "Mat og husholdning",
          name: "Dagligvarer",
          monthly: 8000,
        },
      ],
      goals: [
        {
          id: "g1",
          name: "Buffer",
          category: "Buffer",
          monthly: 4000,
          saved: 20000,
          target: 50000,
          targetDate: "",
        },
      ],
    });

    const all = computeStatistics(data, "2026-11", false, "all");
    assert.equal(all.operatingExpense, 8000);
    assert.equal(all.debtTotal, 20000);
    assert.equal(all.debtInterest, 9000);
    assert.equal(all.debtPrincipal, 11000);
    assert.equal(all.debtUnsplit, 0);
    assert.equal(all.realCost, 17000);
    assert.equal(all.saving, 4000);
    assert.equal(all.interestPct, 15);
    assert.equal(all.principalPct, 18);

    // Filtered to Ola (50% of mortgage only)
    const ola = computeStatistics(data, "2026-11", false, ["p-ola"]);
    assert.equal(ola.debtTotal, 10000);
    assert.equal(ola.debtInterest, 4500);
    assert.equal(ola.debtPrincipal, 5500);
  });
});

describe("getBudgetShareForPerson & isSharedItem", () => {
  it("routes Felles items only to All or filters that explicitly include shared", () => {
    assert.equal(isSharedItem(undefined, VALID_IDS), true);
    assert.equal(
      isSharedItem([{ personId: "removed-id", share: 100 }], VALID_IDS),
      true,
    );
    assert.equal(
      isSharedItem([{ personId: "p-ola", share: 100 }], VALID_IDS),
      false,
    );

    assert.equal(getBudgetShareForPerson(undefined, "all", VALID_IDS), 100);
    assert.equal(getBudgetShareForPerson(undefined, ["shared"], VALID_IDS), 100);
    assert.equal(
      getBudgetShareForPerson(undefined, ["shared", "p-ola"], VALID_IDS),
      100,
    );
    assert.equal(getBudgetShareForPerson(undefined, ["p-ola"], VALID_IDS), 0);
    assert.equal(getBudgetShareForPerson(undefined, ["p-sara"], VALID_IDS), 0);
    assert.equal(getBudgetShareForPerson(undefined, ["p-emma"], VALID_IDS), 0);
    assert.equal(getBudgetShareForPerson(undefined, ["p-liam"], VALID_IDS), 0);
  });

  it("allocates split and solo items only to their assigned people and combines multi-select shares", () => {
    const split = [
      { personId: "p-ola", share: 60 },
      { personId: "p-sara", share: 40 },
    ];
    assert.equal(getBudgetShareForPerson(split, "all", VALID_IDS), 100);
    assert.equal(getBudgetShareForPerson(split, ["shared"], VALID_IDS), 0);
    assert.equal(getBudgetShareForPerson(split, ["p-ola"], VALID_IDS), 60);
    assert.equal(getBudgetShareForPerson(split, ["p-sara"], VALID_IDS), 40);
    assert.equal(
      getBudgetShareForPerson(split, ["p-ola", "p-sara"], VALID_IDS),
      100,
    );
    assert.equal(getBudgetShareForPerson(split, ["p-emma"], VALID_IDS), 0);

    const soloEmma = [{ personId: "p-emma", share: 100 }];
    assert.equal(getBudgetShareForPerson(soloEmma, ["p-emma"], VALID_IDS), 100);
    assert.equal(
      getBudgetShareForPerson(soloEmma, ["p-ola", "p-emma"], VALID_IDS),
      100,
    );
    assert.equal(getBudgetShareForPerson(soloEmma, ["p-ola"], VALID_IDS), 0);
    assert.equal(getBudgetShareForPerson(soloEmma, ["shared"], VALID_IDS), 0);
  });
});
