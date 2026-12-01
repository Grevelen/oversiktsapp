import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addPersonWithAutoSelf,
  countItemsForPerson,
  equalSplits,
  formatSplitsSummary,
  isDepartment,
  normalizeSplits,
  removePersonFromData,
  reorderPeople,
  resolveHorizontalDragIndex,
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

  it("auto-creates self entry when adding the first person, but not for departments or duplicates", () => {
    const firstPerson = {
      id: "p-sara",
      name: "Sara",
      color: "#0C624E",
      kind: "person" as const,
    };
    const res = addPersonWithAutoSelf([], firstPerson, "Ola", "p-self");
    assert.equal(res.people.length, 2);
    assert.equal(res.selfCreated?.id, "p-self");
    assert.equal(res.selfCreated?.name, "Ola");
    assert.notEqual(res.selfCreated?.color, firstPerson.color);
    assert.equal(res.people[0].name, "Ola");
    assert.equal(res.people[1].name, "Sara");

    // Duplicate self name should not create two entries
    const sameName = addPersonWithAutoSelf(
      [],
      { id: "p1", name: "Meg", color: "#0C624E", kind: "person" },
      "Meg",
      "p-self",
    );
    assert.equal(sameName.people.length, 1);
    assert.equal(sameName.selfCreated, null);

    // First department should NOT auto-create self
    const firstDept = addPersonWithAutoSelf(
      [],
      { id: "d1", name: "Drift", color: "#2E5E8C", kind: "department" },
      "Ola",
      "p-self",
    );
    assert.equal(firstDept.people.length, 1);
    assert.equal(firstDept.selfCreated, null);
    assert.equal(isDepartment(firstDept.people[0]), true);

    // Subsequent person should NOT create another self
    const second = addPersonWithAutoSelf(
      res.people,
      { id: "p-emma", name: "Emma", color: "#A8453C", kind: "person" },
      "Ola",
      "p-self-2",
    );
    assert.equal(second.people.length, 3);
    assert.equal(second.selfCreated, null);
  });

  it("reorders people and resolves horizontal drag targets cleanly", () => {
    const people = [
      { id: "p1", name: "Ola", color: "#0C624E" },
      { id: "p2", name: "Kari", color: "#2E5E8C" },
      { id: "p3", name: "Per", color: "#A8453C" },
      { id: "p4", name: "Liv", color: "#95610F" },
    ];
    const moved = reorderPeople(people, 3, 1);
    assert.deepEqual(
      moved.map((p) => p.id),
      ["p1", "p4", "p2", "p3"],
    );
    assert.equal(reorderPeople(people, 1, 1), people);

    const rects = [
      { x: 0, width: 60 },
      { x: 66, width: 64 },
      { x: 136, width: 60 },
      { x: 202, width: 58 },
    ];
    assert.equal(resolveHorizontalDragIndex(rects, 3, 80), 1);
    assert.equal(resolveHorizontalDragIndex(rects, 3, 10), 0);
    assert.equal(resolveHorizontalDragIndex(rects, 0, 240), 3);
  });
});
