import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  countItemsForPerson,
  equalSplits,
  formatSplitsSummary,
  normalizeSplits,
  removePersonFromData,
} from "../src/domain/peopleEngine";
import { migrateAppData } from "../src/domain/migrations";

describe("peopleEngine", () => {
  it("computes equal integer splits summing to 100", () => {
    assert.deepEqual(equalSplits(["p1"]), [{ personId: "p1", share: 100 }]);
    assert.deepEqual(equalSplits(["p1", "p2"]), [
      { personId: "p1", share: 50 },
      { personId: "p2", share: 50 },
    ]);
    assert.deepEqual(equalSplits(["p1", "p2", "p3"]), [
      { personId: "p1", share: 34 },
      { personId: "p2", share: 33 },
      { personId: "p3", share: 33 },
    ]);
  });

  it("normalizes arbitrary splits and drops unknown personIds", () => {
    const valid = new Set(["p1", "p2"]);
    const normalized = normalizeSplits(
      [
        { personId: "p1", share: 3 },
        { personId: "p2", share: 1 },
        { personId: "deleted", share: 5 },
      ],
      valid,
    );
    assert.deepEqual(normalized, [
      { personId: "p1", share: 75 },
      { personId: "p2", share: 25 },
    ]);
    assert.equal(normalizeSplits([], valid), undefined);

    // Extreme skew must still sum strictly to 100 and keep every share >= 1
    const validThree = new Set(["p1", "p2", "p3"]);
    const skewed = normalizeSplits(
      [
        { personId: "p1", share: 99 },
        { personId: "p2", share: 99 },
        { personId: "p3", share: 1 },
      ],
      validThree,
    );
    assert.ok(skewed);
    assert.equal(
      skewed.reduce((sum, s) => sum + s.share, 0),
      100,
    );
    assert.ok(skewed.every((s) => s.share >= 1));
  });

  it("formats single, equal, and custom splits cleanly", () => {
    const people = [
      { id: "p1", name: "Ola", color: "#0C624E" },
      { id: "p2", name: "Kari", color: "#2E5E8C" },
    ];
    assert.equal(formatSplitsSummary(undefined, people), "");
    assert.equal(
      formatSplitsSummary([{ personId: "p1", share: 100 }], people),
      "Ola",
    );
    assert.equal(
      formatSplitsSummary(
        [
          { personId: "p1", share: 50 },
          { personId: "p2", share: 50 },
        ],
        people,
      ),
      "Ola • Kari",
    );
    assert.equal(
      formatSplitsSummary(
        [
          { personId: "p1", share: 60 },
          { personId: "p2", share: 40 },
        ],
        people,
      ),
      "Ola 60% • Kari 40%",
    );
  });

  it("counts and safely removes a person across all 5 collections", () => {
    const data = migrateAppData({
      people: [
        { id: "p1", name: "Ola", color: "#0C624E" },
        { id: "p2", name: "Kari", color: "#2E5E8C" },
      ],
      incomes: [
        {
          id: "in1",
          name: "Lønn",
          category: "Lønn",
          monthly: 40000,
          splits: [{ personId: "p1", share: 100 }],
        },
      ],
      expenses: [
        {
          id: "e1",
          name: "Husleie",
          category: "Bolig",
          monthly: 16000,
          splits: [
            { personId: "p1", share: 60 },
            { personId: "p2", share: 40 },
          ],
        },
      ],
      insurance: [
        {
          id: "i1",
          type: "Bilforsikring",
          provider: "If",
          monthly: 900,
          coverage: "",
          renewal: "",
          splits: [{ personId: "p1", share: 100 }],
        },
      ],
      subscriptions: [
        {
          id: "s1",
          name: "Spotify",
          category: "Musikk",
          monthly: 129,
          renewal: "",
          splits: [
            { personId: "p1", share: 50 },
            { personId: "p2", share: 50 },
          ],
        },
      ],
      goals: [
        {
          id: "g1",
          name: "Buffer",
          category: "Buffer",
          monthly: 2000,
          saved: 10000,
          target: 50000,
          targetDate: "",
          splits: [{ personId: "p1", share: 100 }],
        },
      ],
    });

    assert.equal(countItemsForPerson(data, "p1"), 5);
    assert.equal(countItemsForPerson(data, "p2"), 2);

    const after = removePersonFromData(data, "p1");
    assert.equal(after.people.length, 1);
    // Solo items revert to Felles (undefined)
    assert.equal(after.incomes[0].splits, undefined);
    assert.equal(after.insurance[0].splits, undefined);
    assert.equal(after.goals[0].splits, undefined);
    // Shared items re-normalize remaining person to 100%
    assert.deepEqual(after.expenses[0].splits, [{ personId: "p2", share: 100 }]);
    assert.deepEqual(after.subscriptions[0].splits, [
      { personId: "p2", share: 100 },
    ]);
  });
});
