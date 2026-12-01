import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildCategorizedSections,
  buildDisplayEntries,
  buildMergedGroupDraft,
  createOrUpdateItemGroup,
  dissolveItemGroup,
  insertionSlotToTargetIndex,
  moveOrderKey,
  pruneItemGroupsAndOrders,
  removeItemFromGroup,
  reorderOrderKeys,
  resolveVerticalDragTarget,
  suggestGroupName,
} from "../src/domain/groupingEngine";
import { migrateAppData } from "../src/domain/migrations";
import type { AppData, ItemGroup } from "../src/domain/types";

type SimpleItem = {
  id: string;
  name: string;
  cost: number;
  person: string;
};

describe("groupingEngine", () => {
  const sampleItems: SimpleItem[] = [
    { id: "i-1", name: "Bilforsikring", cost: 1346, person: "Felles" },
    { id: "i-2", name: "Husforsikring Storgata 12", cost: 912, person: "Felles" },
    { id: "i-3", name: "Innboforsikring Storgata 12", cost: 210, person: "Felles" },
    { id: "i-4", name: "Reiseforsikring", cost: 180, person: "Felles" },
  ];

  it("groups linked items with combined total and sorts groups alongside single items", () => {
    const groups = createOrUpdateItemGroup([], {
      scope: "insurance",
      name: "Bolig Storgata 12",
      itemIds: ["i-2", "i-3"],
    });
    assert.equal(groups.length, 1);

    const entries = buildDisplayEntries({
      items: sampleItems,
      groups,
      scope: "insurance",
      sort: "cost-desc",
      getId: (x) => x.id,
      getValue: (x) => x.cost,
      getCategory: (x) => x.name,
      getPerson: (x) => x.person,
      locale: "nb",
    });

    assert.equal(entries.length, 3);
    assert.equal(entries[0].kind, "single");
    assert.equal(entries[0].key, "i-1");
    assert.equal(entries[1].kind, "group");
    if (entries[1].kind === "group") {
      assert.equal(entries[1].group.name, "Bolig Storgata 12");
      assert.equal(entries[1].items.length, 2);
      assert.equal(entries[1].sortValue, 1122);
    }
    assert.equal(entries[2].kind, "single");
    assert.equal(entries[2].key, "i-4");
  });

  it("respects custom sort order for both groups and single items and supports moving up/down", () => {
    const groups: ItemGroup[] = [
      { id: "grp-1", scope: "insurance", name: "Bolig Storgata 12", itemIds: ["i-2", "i-3"] },
    ];

    const initialOrder = ["i-4", "grp-1", "i-1"];
    const movedUp = moveOrderKey(initialOrder, "grp-1", "up");
    assert.deepEqual(movedUp, ["grp-1", "i-4", "i-1"]);

    const entries = buildDisplayEntries({
      items: sampleItems,
      groups,
      scope: "insurance",
      sort: "custom",
      customOrder: movedUp,
      getId: (x) => x.id,
      getValue: (x) => x.cost,
      getCategory: (x) => x.name,
      getPerson: (x) => x.person,
      locale: "nb",
    });

    assert.deepEqual(
      entries.map((e) => e.key),
      ["grp-1", "i-4", "i-1"],
    );
  });

  it("reassigning an item to a new group removes it from the old group and dissolves groups below 2 items", () => {
    let groups = createOrUpdateItemGroup([], {
      scope: "insurance",
      name: "Gruppe A",
      itemIds: ["i-2", "i-3"],
    });
    assert.equal(groups.length, 1);

    groups = createOrUpdateItemGroup(groups, {
      scope: "insurance",
      name: "Gruppe B",
      itemIds: ["i-3", "i-4"],
    });

    // Gruppe A had only 1 item left so it dissolved cleanly
    assert.equal(groups.length, 1);
    assert.equal(groups[0].name, "Gruppe B");
    assert.deepEqual(groups[0].itemIds, ["i-3", "i-4"]);
  });

  it("dissolves groups cleanly and removes single items from groups", () => {
    const groups: ItemGroup[] = [
      { id: "grp-1", scope: "insurance", name: "Pakke", itemIds: ["i-1", "i-2", "i-3"] },
    ];

    const afterRemoveOne = removeItemFromGroup(groups, "grp-1", "i-1");
    assert.equal(afterRemoveOne.length, 1);
    assert.deepEqual(afterRemoveOne[0].itemIds, ["i-2", "i-3"]);

    const afterRemoveSecond = removeItemFromGroup(afterRemoveOne, "grp-1", "i-2");
    assert.equal(afterRemoveSecond.length, 0);

    const afterDissolve = dissolveItemGroup(groups, "grp-1");
    assert.equal(afterDissolve.length, 0);
  });

  it("prunes deleted item IDs from itemGroups and customSortOrders and survives migrateAppData", () => {
    const data: AppData = migrateAppData({
      insurance: [
        { id: "i-1", type: "Bil", provider: "KLP", monthly: 1000, coverage: "", renewal: "" },
        { id: "i-2", type: "Hus", provider: "If", monthly: 900, coverage: "", renewal: "" },
        { id: "i-3", type: "Innbo", provider: "If", monthly: 200, coverage: "", renewal: "" },
      ],
      itemGroups: [
        { id: "grp-1", scope: "insurance", name: "Hus + Innbo", itemIds: ["i-2", "i-3"] },
        { id: "grp-dead", scope: "insurance", name: "Ugyldig", itemIds: ["i-1", "missing-id"] },
      ],
      customSortOrders: {
        insurance: ["grp-1", "i-1", "grp-dead", "missing-id"],
      },
      sortPreferences: {
        insurance: "custom",
      },
    });

    assert.equal(data.itemGroups?.length, 1);
    assert.equal(data.itemGroups?.[0].id, "grp-1");
    assert.deepEqual(data.customSortOrders?.insurance, ["grp-1", "i-1"]);
    assert.equal(data.sortPreferences?.insurance, "custom");

    // Deleting i-2 should dissolve grp-1 and remove it from customSortOrders
    const afterDelete = pruneItemGroupsAndOrders({
      ...data,
      insurance: data.insurance.filter((x) => x.id !== "i-2"),
    });
    assert.equal(afterDelete.itemGroups?.length, 0);
    assert.deepEqual(afterDelete.customSortOrders?.insurance, ["i-1"]);
  });

  it("suggests a smart shared name from common tokens", () => {
    assert.equal(
      suggestGroupName(["Husforsikring Storgata 12", "Innboforsikring Storgata 12"]),
      "Storgata 12",
    );
    assert.equal(suggestGroupName(["Bilforsikring", "Reiseforsikring"]), "");
  });

  it("reorders keys arbitrarily and resolves vertical drag merge vs reorder targets", () => {
    assert.deepEqual(reorderOrderKeys(["a", "b", "c", "d"], 3, 1), [
      "a",
      "d",
      "b",
      "c",
    ]);
    assert.deepEqual(reorderOrderKeys(["a", "b", "c"], 0, 2), ["b", "c", "a"]);

    const rects = [
      { key: "a", y: 0, height: 70 },
      { key: "b", y: 79, height: 70 },
      { key: "c", y: 158, height: 70 },
    ];
    // Dragging "a" over center of "b" -> merge
    assert.deepEqual(resolveVerticalDragTarget(rects, "a", 114), {
      kind: "merge",
      targetKey: "b",
    });
    // Dragging "a" into gap between "b" and "c" -> reorder slot 2 (after b)
    assert.deepEqual(resolveVerticalDragTarget(rects, "a", 153), {
      kind: "reorder",
      insertIndex: 2,
    });
    assert.equal(insertionSlotToTargetIndex(0, 2, 3), 1);
    // Dragging "c" above "a" -> reorder slot 0
    assert.deepEqual(resolveVerticalDragTarget(rects, "c", 5), {
      kind: "reorder",
      insertIndex: 0,
    });
    assert.equal(insertionSlotToTargetIndex(2, 0, 3), 0);
    // Hovering own slot -> none
    assert.deepEqual(resolveVerticalDragTarget(rects, "a", 35), {
      kind: "none",
    });
  });

  it("builds smart merged group drafts when dropping items onto items or groups", () => {
    // Identical titles -> shared title
    const sameName = buildMergedGroupDraft({
      source: { kind: "single", key: "in-1", id: "in-1", title: "Barnetrygd", category: "Støtte" },
      target: { kind: "single", key: "in-2", id: "in-2", title: "Barnetrygd", category: "Støtte" },
      scope: "income",
    });
    assert.equal(sameName?.name, "Barnetrygd");
    assert.deepEqual(sameName?.itemIds, ["in-2", "in-1"]);

    // Same category without shared title tokens -> translated category name
    const sameCat = buildMergedGroupDraft({
      source: { kind: "single", key: "in-1", id: "in-1", title: "Bedrift A", category: "Lønn" },
      target: { kind: "single", key: "in-2", id: "in-2", title: "Firma B", category: "Lønn" },
      scope: "income",
      translateCategory: (c) => (c === "Lønn" ? "Salary" : c),
    });
    assert.equal(sameCat?.name, "Salary");

    // Different categories -> combined title
    const diffCat = buildMergedGroupDraft({
      source: { kind: "single", key: "e-1", id: "e-1", title: "Strøm", category: "Strøm" },
      target: { kind: "single", key: "e-2", id: "e-2", title: "Internett", category: "Internett" },
      scope: "expense",
    });
    assert.equal(diffCat?.name, "Internett + Strøm");

    // Dropping single item onto existing group -> keeps group id and name
    const existingGroup: ItemGroup = {
      id: "grp-1",
      scope: "income",
      name: "Barnetrygd",
      itemIds: ["in-1", "in-2"],
    };
    const intoGroup = buildMergedGroupDraft({
      source: { kind: "single", key: "in-3", id: "in-3", title: "Tillegg" },
      target: { kind: "group", key: "grp-1", group: existingGroup, title: "Barnetrygd" },
      scope: "income",
    });
    assert.equal(intoGroup?.id, "grp-1");
    assert.equal(intoGroup?.name, "Barnetrygd");
    assert.deepEqual(intoGroup?.itemIds, ["in-1", "in-2", "in-3"]);
  });

  it("sorts linked groups alongside category sections under all sort modes", () => {
    type Row = { id: string; name: string; category: string; value: number; person: string };
    const rows: Row[] = [
      { id: "in-1", name: "Bedrift A", category: "Lønn", value: 40000, person: "zzz" },
      { id: "in-2", name: "Bedrift B", category: "Lønn", value: 37000, person: "zzz" },
      { id: "in-3", name: "Studielån", category: "Studielån", value: 8000, person: "zzz" },
      { id: "in-4", name: "Barnetrygd", category: "Barnetrygd", value: 2012, person: "Kari" },
      { id: "in-5", name: "Barnetrygd", category: "Barnetrygd", value: 2012, person: "Ola" },
    ];
    const groups: ItemGroup[] = [
      { id: "grp-b", scope: "income", name: "Barnetrygd", itemIds: ["in-4", "in-5"] },
    ];

    const run = (sort: "cost-desc" | "cost-asc" | "category-asc" | "category-desc" | "person-asc") => {
      const entries = buildDisplayEntries({
        items: rows,
        groups,
        scope: "income",
        sort,
        getId: (r) => r.id,
        getValue: (r) => r.value,
        getCategory: (r) => r.category,
        getPerson: (r) => r.person,
        locale: "nb",
      });
      return buildCategorizedSections({
        entries,
        sort,
        getCategory: (r) => r.category,
        translateCategory: (c) => c,
        locale: "nb",
      }).map((s) => s.title);
    };

    assert.deepEqual(run("cost-desc"), ["Lønn", "Studielån", "Barnetrygd"]);
    assert.deepEqual(run("cost-asc"), ["Barnetrygd", "Studielån", "Lønn"]);
    assert.deepEqual(run("category-asc"), ["Barnetrygd", "Lønn", "Studielån"]);
    assert.deepEqual(run("category-desc"), ["Studielån", "Lønn", "Barnetrygd"]);
    assert.deepEqual(run("person-asc"), ["Barnetrygd", "Lønn", "Studielån"]);

    // Cross-category linked group also follows sort rules rather than being pinned at top
    const crossGroups: ItemGroup[] = [
      { id: "grp-mix", scope: "income", name: "Annen støtte", itemIds: ["in-3", "in-4"] },
    ];
    const entriesDesc = buildDisplayEntries({
      items: rows,
      groups: crossGroups,
      scope: "income",
      sort: "cost-desc",
      getId: (r) => r.id,
      getValue: (r) => r.value,
      getCategory: (r) => r.category,
      getPerson: (r) => r.person,
      locale: "nb",
    });
    const sectionsDesc = buildCategorizedSections({
      entries: entriesDesc,
      sort: "cost-desc",
      getCategory: (r) => r.category,
      translateCategory: (c) => c,
      locale: "nb",
    });
    assert.deepEqual(
      sectionsDesc.map((s) => s.title),
      ["Lønn", "Annen støtte", "Barnetrygd"],
    );
  });
});
