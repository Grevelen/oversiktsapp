import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DATA_VERSION,
  countAppDataItems,
  householdStorageKey,
  migrateAppData,
  parseStoredAppData,
  parseStoredWorkspace,
  workspaceKey,
} from "../src/domain/migrations";

describe("migrations", () => {
  it("normalizes empty or malformed input to a clean seed structure", () => {
    const result = migrateAppData(null);
    assert.equal(result.dataVersion, DATA_VERSION);
    assert.deepEqual(result.incomes, []);
    assert.deepEqual(result.expenses, []);
    assert.deepEqual(result.insurance, []);
    assert.deepEqual(result.subscriptions, []);
    assert.deepEqual(result.goals, []);
    assert.equal(result.onboardingComplete, false);
  });

  it("backfills registeredAmount, registeredPeriod, and insuredValueUnit", () => {
    const migrated = migrateAppData({
      incomes: [{ id: "in1", name: "Lønn", category: "Lønn", monthly: 45000 }],
      insurance: [
        {
          id: "i1",
          type: "Bilforsikring",
          provider: "If",
          monthly: 800,
          coverage: "Kasko",
          renewal: "01.06.2027",
        },
      ],
      dismissedInsights: [
        "negative-123",
        "negative-456",
        "buffer-new",
        "surplus-999",
      ],
      skippedSetup: ["income", "invalid-step"],
    });

    assert.equal(migrated.incomes[0].registeredAmount, 45000);
    assert.equal(migrated.incomes[0].registeredPeriod, "month");
    assert.equal(migrated.insurance[0].insuredValueUnit, "kr");
    assert.equal(migrated.onboardingComplete, true);
    assert.deepEqual(migrated.dismissedInsights, [
      "negative-budget",
      "buffer-missing",
      "budget-surplus",
    ]);
    assert.deepEqual(migrated.skippedSetup, ["income"]);
  });

  it("counts all five entity collections including insurance", () => {
    const data = migrateAppData({
      incomes: [{ id: "1", name: "Lønn", category: "Lønn", monthly: 30000 }],
      expenses: [{ id: "2", name: "Husleie", category: "Bolig", monthly: 12000 }],
      insurance: [
        {
          id: "3",
          type: "Innbo",
          provider: "Tryg",
          monthly: 200,
          coverage: "",
          renewal: "",
        },
      ],
      subscriptions: [
        {
          id: "4",
          name: "Spotify",
          category: "Musikk",
          monthly: 129,
          renewal: "",
        },
      ],
      goals: [
        {
          id: "5",
          name: "Buffer",
          category: "Buffer",
          monthly: 2000,
          saved: 10000,
          target: 50000,
          targetDate: "",
        },
      ],
    });
    assert.equal(countAppDataItems(data), 5);
  });

  it("returns null when stored JSON is invalid", () => {
    assert.equal(parseStoredAppData("{invalid json"), null);
    assert.ok(parseStoredAppData("{}"));
  });

  it("initializes and sanitizes customCategories on v7 migration without affecting item counts", () => {
    const data = migrateAppData({
      dataVersion: 6,
      customCategories: {
        income: ["  Styrehonorar ", "styrehonorar", "Barnetrygd", ""],
        expense: ["Kaffe"],
      },
    });
    assert.equal(data.dataVersion, DATA_VERSION);
    assert.deepEqual(data.customCategories, {
      income: ["Styrehonorar"],
      expense: ["Kaffe"],
      insurance: [],
      subscription: [],
    });
    assert.equal(countAppDataItems(data), 0);
    assert.equal(data.onboardingComplete, false);
  });

  it("parses and keys personal and household workspaces safely", () => {
    assert.deepEqual(parseStoredWorkspace(null), { kind: "personal" });
    assert.deepEqual(parseStoredWorkspace("{bad json"), { kind: "personal" });
    assert.deepEqual(
      parseStoredWorkspace(JSON.stringify({ kind: "household", householdId: "" })),
      { kind: "personal" },
    );
    assert.deepEqual(
      parseStoredWorkspace(
        JSON.stringify({
          kind: "household",
          householdId: "hh-123",
          name: " Familien Nordmann ",
        }),
      ),
      { kind: "household", householdId: "hh-123", name: "Familien Nordmann" },
    );
    assert.equal(householdStorageKey("hh-123"), "@oversiktsapp/household/hh-123");
    assert.equal(workspaceKey({ kind: "personal" }), "personal");
    assert.equal(
      workspaceKey({ kind: "household", householdId: "hh-123", name: "Test" }),
      "household:hh-123",
    );
  });

  it("preserves person and department kinds during migration", () => {
    const migrated = migrateAppData({
      people: [
        { id: "p1", name: "  Sara ", color: "#0C624E", kind: "person" },
        { id: "d1", name: "Drift", color: "#2E5E8C", kind: "department" },
        { id: "p2", name: "Legacy", color: "#A8453C" },
      ],
    });
    assert.equal(migrated.people.length, 3);
    assert.equal(migrated.people[0].name, "Sara");
    assert.equal(migrated.people[0].kind, "person");
    assert.equal(migrated.people[1].kind, "department");
    assert.equal(migrated.people[2].kind, undefined);
  });

  it("preserves optional budgetName and migratedToHouseholdId fields during migration", () => {
    const migrated = migrateAppData({
      budgetName: "  Hytta  ",
      migratedToHouseholdId: "hh-42",
    });
    assert.equal(migrated.budgetName, "Hytta");
    assert.equal(migrated.migratedToHouseholdId, "hh-42");

    const empty = migrateAppData({
      budgetName: "   ",
      migratedToHouseholdId: "",
    });
    assert.equal(empty.budgetName, undefined);
    assert.equal(empty.migratedToHouseholdId, undefined);
  });

  it("preserves valid budgetType and uses it when normalizing customCategories", () => {
    const omitted = migrateAppData({});
    assert.equal(omitted.budgetType, undefined);
    assert.equal("budgetType" in omitted, false);

    const personal = migrateAppData({ budgetType: "personal" });
    assert.equal(personal.budgetType, "personal");

    const invalid = migrateAppData({ budgetType: "enterprise" });
    assert.equal(invalid.budgetType, undefined);
    assert.equal("budgetType" in invalid, false);

    const business = migrateAppData({
      budgetType: "business",
      customCategories: {
        income: ["Tjenestesalg", "Sponsorinntekt"],
        expense: ["Arbeidsgiveravgift", "Egen kostnad"],
        insurance: ["Yrkesskadeforsikring", "Maskinforsikring"],
        subscription: ["Fiken", "Internt verktøy"],
      },
    });
    assert.equal(business.budgetType, "business");
    assert.deepEqual(business.customCategories, {
      income: ["Sponsorinntekt"],
      expense: ["Egen kostnad"],
      insurance: ["Maskinforsikring"],
      subscription: ["Internt verktøy"],
    });
  });
});
