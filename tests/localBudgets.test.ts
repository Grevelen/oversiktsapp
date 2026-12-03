import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  LOCAL_BUDGET_STORAGE_PREFIX,
  LOCAL_DEFAULT_BUDGET_ID,
  STORAGE_KEY,
  localBudgetStorageKey,
  parseLocalBudgetsIndex,
  parseStoredWorkspace,
  workspaceForLocalBudget,
  workspaceKey,
} from "../src/domain/migrations";

describe("local multi-budget storage & workspaces", () => {
  it("maps the default local budget to STORAGE_KEY and extra local budgets to dedicated keys", () => {
    assert.equal(localBudgetStorageKey(LOCAL_DEFAULT_BUDGET_ID), STORAGE_KEY);
    assert.equal(
      localBudgetStorageKey("lb_demo_1"),
      `${LOCAL_BUDGET_STORAGE_PREFIX}lb_demo_1`,
    );
  });

  it("produces stable workspace keys and round-trips local workspaces", () => {
    assert.equal(workspaceKey({ kind: "personal" }), "personal");
    assert.equal(
      workspaceKey({ kind: "local", localId: "lb_1", name: "Bedrift AS" }),
      "local:lb_1",
    );
    assert.equal(
      workspaceKey({ kind: "household", householdId: "h_1", name: "Familien" }),
      "household:h_1",
    );

    const parsedLocal = parseStoredWorkspace(
      JSON.stringify({ kind: "local", localId: "lb_1", name: "Bedrift AS" }),
    );
    assert.deepEqual(parsedLocal, {
      kind: "local",
      localId: "lb_1",
      name: "Bedrift AS",
    });

    const parsedDefaultLocal = parseStoredWorkspace(
      JSON.stringify({
        kind: "local",
        localId: LOCAL_DEFAULT_BUDGET_ID,
        name: "Privat",
      }),
    );
    assert.deepEqual(parsedDefaultLocal, { kind: "personal" });
  });

  it("maps LocalBudgetSummary entries to personal or local ActiveWorkspace", () => {
    assert.deepEqual(
      workspaceForLocalBudget({ id: LOCAL_DEFAULT_BUDGET_ID, name: "Privat" }),
      { kind: "personal" },
    );
    assert.deepEqual(
      workspaceForLocalBudget({ id: "lb_2", name: "Hytte" }),
      { kind: "local", localId: "lb_2", name: "Hytte" },
    );
  });

  it("parses, trims, deduplicates, and rejects invalid local budgets index payloads", () => {
    assert.equal(parseLocalBudgetsIndex(null), null);
    assert.equal(parseLocalBudgetsIndex("not-json"), null);
    assert.equal(parseLocalBudgetsIndex("[]"), null);

    const parsed = parseLocalBudgetsIndex(
      JSON.stringify([
        { id: LOCAL_DEFAULT_BUDGET_ID, name: " Privat " },
        { id: "lb_1", name: " Bedrift AS " },
        { id: "lb_1", name: "Duplicate" },
        { id: "", name: "Empty id" },
        null,
      ]),
    );
    assert.deepEqual(parsed, [
      { id: LOCAL_DEFAULT_BUDGET_ID, name: "Privat" },
      { id: "lb_1", name: "Bedrift AS" },
    ]);
  });
});
