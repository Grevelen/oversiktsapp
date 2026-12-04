import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ActiveWorkspace, AppData, BudgetType } from "../domain/types";
import { uid } from "../domain/formatters";
import { clearReviewMeta } from "../services/storeReview";
import {
  HOUSEHOLD_STORAGE_PREFIX,
  LOCAL_BUDGETS_INDEX_KEY,
  LOCAL_BUDGET_STORAGE_PREFIX,
  LOCAL_DEFAULT_BUDGET_ID,
  STORAGE_KEY,
  STORAGE_OWNER_KEY,
  WORKSPACE_STORAGE_KEY,
  householdStorageKey,
  localBudgetStorageKey,
  migrateAppData,
  parseLocalBudgetsIndex,
  parseStoredAppData,
  parseStoredWorkspace,
  seed,
  workspaceForLocalBudget,
  workspaceKey,
  type LocalBudgetSummary,
} from "../domain/migrations";

type WorkspaceState = {
  workspace: ActiveWorkspace;
  data: AppData;
};

function storageKeyFor(workspace: ActiveWorkspace): string {
  if (workspace.kind === "personal") return STORAGE_KEY;
  if (workspace.kind === "local") return localBudgetStorageKey(workspace.localId);
  return householdStorageKey(workspace.householdId);
}

export function useAppStorage() {
  const [state, setState] = useState<WorkspaceState>({
    workspace: { kind: "personal" },
    data: seed,
  });
  const [localBudgets, setLocalBudgets] = useState<LocalBudgetSummary[]>([
    { id: LOCAL_DEFAULT_BUDGET_ID, name: "" },
  ]);
  const [ready, setReady] = useState(false);

  const stateRef = useRef<WorkspaceState>(state);
  stateRef.current = state;
  const localBudgetsRef = useRef<LocalBudgetSummary[]>(localBudgets);
  localBudgetsRef.current = localBudgets;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [rawWs, rawLocalIndex] = await Promise.all([
          AsyncStorage.getItem(WORKSPACE_STORAGE_KEY),
          AsyncStorage.getItem(LOCAL_BUDGETS_INDEX_KEY),
        ]);
        let restoredWs = parseStoredWorkspace(rawWs);
        const parsedIndex = parseLocalBudgetsIndex(rawLocalIndex);

        const rawPrimary =
          restoredWs.kind === "personal"
            ? await AsyncStorage.getItem(STORAGE_KEY)
            : null;
        const primaryData = rawPrimary ? parseStoredAppData(rawPrimary) : null;

        let resolvedLocalBudgets: LocalBudgetSummary[] =
          parsedIndex ?? [
            {
              id: LOCAL_DEFAULT_BUDGET_ID,
              name: primaryData?.budgetName?.trim() || "",
            },
          ];

        if (restoredWs.kind === "local") {
          const restoredLocalId = restoredWs.localId;
          if (!resolvedLocalBudgets.some((b) => b.id === restoredLocalId)) {
            resolvedLocalBudgets = [
              ...resolvedLocalBudgets,
              { id: restoredLocalId, name: restoredWs.name },
            ];
          }
        }

        if (
          restoredWs.kind === "personal" &&
          parsedIndex &&
          !parsedIndex.some((b) => b.id === LOCAL_DEFAULT_BUDGET_ID)
        ) {
          restoredWs = workspaceForLocalBudget(parsedIndex[0]);
        }

        const key = storageKeyFor(restoredWs);
        const rawData =
          restoredWs.kind === "personal" && rawPrimary !== null
            ? rawPrimary
            : await AsyncStorage.getItem(key);
        const restoredData = rawData ? parseStoredAppData(rawData) : null;

        if (restoredData?.budgetName?.trim()) {
          const activeLocalId =
            restoredWs.kind === "personal"
              ? LOCAL_DEFAULT_BUDGET_ID
              : restoredWs.kind === "local"
                ? restoredWs.localId
                : null;
          if (activeLocalId) {
            resolvedLocalBudgets = resolvedLocalBudgets.map((b) =>
              b.id === activeLocalId && !b.name
                ? { ...b, name: restoredData.budgetName!.trim() }
                : b,
            );
          }
        }

        if (active) {
          setLocalBudgets(resolvedLocalBudgets);
          setState({
            workspace: restoredWs,
            data: restoredData ?? seed,
          });
        }
      } catch {
        // Ignore corrupt/unreadable storage and fall back to personal seed.
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Atomic persistence: state.data is always persisted to storageKeyFor(state.workspace).
  useEffect(() => {
    if (!ready) return;
    const key = storageKeyFor(state.workspace);
    AsyncStorage.setItem(
      key,
      JSON.stringify(migrateAppData(state.data)),
    ).catch(() => {});
  }, [state.data, state.workspace, ready]);

  const setData: Dispatch<SetStateAction<AppData>> = useCallback((action) => {
    setState((prev) => {
      const nextData =
        typeof action === "function"
          ? (action as (prevState: AppData) => AppData)(prev.data)
          : action;
      return { ...prev, data: nextData };
    });
  }, []);

  const setDataForWorkspace = useCallback(
    (expectedKey: string, next: AppData) => {
      setState((prev) => {
        if (workspaceKey(prev.workspace) !== expectedKey) return prev;
        return { ...prev, data: migrateAppData(next) };
      });
    },
    [],
  );

  const switchWorkspaceLocal = useCallback(
    async (
      nextWorkspace: ActiveWorkspace,
      overrideData?: AppData,
    ): Promise<AppData> => {
      const current = stateRef.current;
      // Persist outgoing workspace before switching.
      await AsyncStorage.setItem(
        storageKeyFor(current.workspace),
        JSON.stringify(migrateAppData(current.data)),
      ).catch(() => {});

      await AsyncStorage.setItem(
        WORKSPACE_STORAGE_KEY,
        JSON.stringify(nextWorkspace),
      ).catch(() => {});

      const nextKey = storageKeyFor(nextWorkspace);
      let nextData: AppData;
      if (overrideData) {
        nextData = migrateAppData(overrideData);
        await AsyncStorage.setItem(nextKey, JSON.stringify(nextData)).catch(
          () => {},
        );
      } else {
        const raw = await AsyncStorage.getItem(nextKey).catch(() => null);
        nextData = (raw ? parseStoredAppData(raw) : null) ?? seed;
      }

      setState({ workspace: nextWorkspace, data: nextData });
      return nextData;
    },
    [],
  );

  const getFallbackLocalWorkspace = useCallback((): ActiveWorkspace => {
    const first = localBudgetsRef.current[0];
    if (!first) return { kind: "personal" };
    return workspaceForLocalBudget(first);
  }, []);

  const createLocalBudget = useCallback(
    async (
      name: string,
      seedMode: "current" | "empty",
      budgetType: BudgetType = "personal",
    ): Promise<string> => {
      const trimmed = name.trim();
      if (!trimmed) {
        throw new Error("Budget name is required");
      }
      const localId = uid("lb");
      const current = stateRef.current.data;
      const { migratedToHouseholdId: _mig, ...cleanCurrent } =
        migrateAppData(current);
      const initialPayload: AppData =
        seedMode === "current"
          ? {
              ...cleanCurrent,
              budgetName: trimmed,
              budgetType,
              onboardingComplete: true,
            }
          : {
              ...seed,
              budgetName: trimmed,
              budgetType,
              onboardingComplete: budgetType === "business" ? false : true,
              locale: current.locale ?? "nb",
              currency: current.currency ?? "NOK",
            };

      const nextIndex: LocalBudgetSummary[] = [
        ...localBudgetsRef.current,
        { id: localId, name: trimmed },
      ];
      localBudgetsRef.current = nextIndex;
      setLocalBudgets(nextIndex);
      await AsyncStorage.setItem(
        LOCAL_BUDGETS_INDEX_KEY,
        JSON.stringify(nextIndex),
      ).catch(() => {});

      await switchWorkspaceLocal(
        { kind: "local", localId, name: trimmed },
        initialPayload,
      );
      return localId;
    },
    [switchWorkspaceLocal],
  );

  const renameLocalBudgetById = useCallback(
    async (localId: string, nextName: string): Promise<void> => {
      const trimmed = nextName.trim();
      if (!trimmed) return;

      const nextIndex = localBudgetsRef.current.map((b) =>
        b.id === localId ? { ...b, name: trimmed } : b,
      );
      localBudgetsRef.current = nextIndex;
      setLocalBudgets(nextIndex);
      await AsyncStorage.setItem(
        LOCAL_BUDGETS_INDEX_KEY,
        JSON.stringify(nextIndex),
      ).catch(() => {});

      const currentWs = stateRef.current.workspace;
      const isCurrentLocal =
        (localId === LOCAL_DEFAULT_BUDGET_ID && currentWs.kind === "personal") ||
        (currentWs.kind === "local" && currentWs.localId === localId);

      if (isCurrentLocal) {
        if (currentWs.kind === "local") {
          const updatedWs: ActiveWorkspace = {
            kind: "local",
            localId,
            name: trimmed,
          };
          await AsyncStorage.setItem(
            WORKSPACE_STORAGE_KEY,
            JSON.stringify(updatedWs),
          ).catch(() => {});
          setState((prev) => ({
            workspace: updatedWs,
            data: { ...prev.data, budgetName: trimmed },
          }));
        } else {
          setState((prev) => ({
            ...prev,
            data: { ...prev.data, budgetName: trimmed },
          }));
        }
        return;
      }

      const key = localBudgetStorageKey(localId);
      const raw = await AsyncStorage.getItem(key).catch(() => null);
      const parsed = (raw ? parseStoredAppData(raw) : null) ?? seed;
      await AsyncStorage.setItem(
        key,
        JSON.stringify(migrateAppData({ ...parsed, budgetName: trimmed })),
      ).catch(() => {});
    },
    [],
  );

  const deleteLocalBudget = useCallback(
    async (localId: string): Promise<void> => {
      const remaining = localBudgetsRef.current.filter((b) => b.id !== localId);
      const currentWs = stateRef.current.workspace;
      const isCurrentLocal =
        (localId === LOCAL_DEFAULT_BUDGET_ID && currentWs.kind === "personal") ||
        (currentWs.kind === "local" && currentWs.localId === localId);

      await AsyncStorage.removeItem(localBudgetStorageKey(localId)).catch(
        () => {},
      );

      if (remaining.length > 0) {
        localBudgetsRef.current = remaining;
        setLocalBudgets(remaining);
        await AsyncStorage.setItem(
          LOCAL_BUDGETS_INDEX_KEY,
          JSON.stringify(remaining),
        ).catch(() => {});

        if (isCurrentLocal) {
          const fallbackWs = workspaceForLocalBudget(remaining[0]);
          await AsyncStorage.setItem(
            WORKSPACE_STORAGE_KEY,
            JSON.stringify(fallbackWs),
          ).catch(() => {});
          const rawNext = await AsyncStorage.getItem(
            storageKeyFor(fallbackWs),
          ).catch(() => null);
          const nextData =
            (rawNext ? parseStoredAppData(rawNext) : null) ?? seed;
          setState({ workspace: fallbackWs, data: nextData });
        }
        return;
      }

      // Deleting the very last local budget resets cleanly to an empty personal budget.
      const currentData = stateRef.current.data;
      const freshData: AppData = {
        ...seed,
        locale: currentData.locale ?? "nb",
        currency: currentData.currency ?? "NOK",
        onboardingComplete: true,
      };
      const resetIndex: LocalBudgetSummary[] = [
        { id: LOCAL_DEFAULT_BUDGET_ID, name: "" },
      ];
      localBudgetsRef.current = resetIndex;
      setLocalBudgets(resetIndex);
      await AsyncStorage.removeItem(LOCAL_BUDGETS_INDEX_KEY).catch(() => {});
      await AsyncStorage.setItem(
        WORKSPACE_STORAGE_KEY,
        JSON.stringify({ kind: "personal" }),
      ).catch(() => {});
      await AsyncStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(migrateAppData(freshData)),
      ).catch(() => {});
      setState({ workspace: { kind: "personal" }, data: freshData });
    },
    [],
  );

  const readAllLocalBudgetsForMigration = useCallback(async (): Promise<
    { id: string; name: string; data: AppData }[]
  > => {
    const list =
      localBudgetsRef.current.length > 0
        ? localBudgetsRef.current
        : [{ id: LOCAL_DEFAULT_BUDGET_ID, name: "" }];
    const currentWs = stateRef.current.workspace;
    return Promise.all(
      list.map(async (b) => {
        const isCurrent =
          (b.id === LOCAL_DEFAULT_BUDGET_ID && currentWs.kind === "personal") ||
          (currentWs.kind === "local" && currentWs.localId === b.id);
        if (isCurrent) {
          return {
            id: b.id,
            name: b.name || stateRef.current.data.budgetName?.trim() || "",
            data: migrateAppData(stateRef.current.data),
          };
        }
        const raw = await AsyncStorage.getItem(
          localBudgetStorageKey(b.id),
        ).catch(() => null);
        const parsed = (raw ? parseStoredAppData(raw) : null) ?? seed;
        return {
          id: b.id,
          name: b.name || parsed.budgetName?.trim() || "",
          data: parsed,
        };
      }),
    );
  }, []);

  const markLocalBudgetMigrated = useCallback(
    async (localId: string, householdId: string): Promise<void> => {
      const key = localBudgetStorageKey(localId);
      const raw = await AsyncStorage.getItem(key).catch(() => null);
      const parsed = (raw ? parseStoredAppData(raw) : null) ?? seed;
      await AsyncStorage.setItem(
        key,
        JSON.stringify(
          migrateAppData({ ...parsed, migratedToHouseholdId: householdId }),
        ),
      ).catch(() => {});
    },
    [],
  );

  const updateWorkspaceName = useCallback(
    async (householdId: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      const current = stateRef.current.workspace;
      if (
        current.kind === "household" &&
        current.householdId === householdId
      ) {
        const updated: ActiveWorkspace = {
          kind: "household",
          householdId,
          name: trimmed,
        };
        await AsyncStorage.setItem(
          WORKSPACE_STORAGE_KEY,
          JSON.stringify(updated),
        ).catch(() => {});
        setState((prev) =>
          prev.workspace.kind === "household" &&
          prev.workspace.householdId === householdId
            ? { ...prev, workspace: updated }
            : prev,
        );
      }
    },
    [],
  );

  const readWorkspaceCacheLocal = useCallback(
    async (target: ActiveWorkspace): Promise<AppData> => {
      const raw = await AsyncStorage.getItem(storageKeyFor(target)).catch(
        () => null,
      );
      return (raw ? parseStoredAppData(raw) : null) ?? seed;
    },
    [],
  );

  const writeWorkspaceCacheLocal = useCallback(
    async (target: ActiveWorkspace, next: AppData): Promise<void> => {
      const migrated = migrateAppData(next);
      await AsyncStorage.setItem(
        storageKeyFor(target),
        JSON.stringify(migrated),
      ).catch(() => {});
    },
    [],
  );

  const removeHouseholdLocalCache = useCallback(async (householdId: string) => {
    await AsyncStorage.removeItem(householdStorageKey(householdId)).catch(
      () => {},
    );
  }, []);

  const purgeAllHouseholdCaches = useCallback(async () => {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const householdKeys = keys.filter((k) =>
        k.startsWith(HOUSEHOLD_STORAGE_PREFIX),
      );
      if (householdKeys.length > 0) {
        await AsyncStorage.multiRemove(householdKeys);
      }
    } catch {}
  }, []);

  const getLocalStorageOwner = useCallback(async (): Promise<string | null> => {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_OWNER_KEY);
      return raw && raw.trim() ? raw.trim() : null;
    } catch {
      return null;
    }
  }, []);

  const setLocalStorageOwner = useCallback(
    async (userId: string | null): Promise<void> => {
      try {
        if (userId) {
          await AsyncStorage.setItem(STORAGE_OWNER_KEY, userId);
        } else {
          await AsyncStorage.removeItem(STORAGE_OWNER_KEY);
        }
      } catch {}
    },
    [],
  );

  const clearLocalStorage = useCallback(
    async (options?: { preserveOwner?: boolean }) => {
      const current = stateRef.current.workspace;
      const key = storageKeyFor(current);
      await AsyncStorage.removeItem(key).catch(() => {});
      if (
        (current.kind === "personal" || current.kind === "local") &&
        !options?.preserveOwner
      ) {
        await AsyncStorage.removeItem(STORAGE_OWNER_KEY).catch(() => {});
      }
      setState((prev) => ({
        ...prev,
        data: {
          ...seed,
          locale: prev.data.locale ?? "nb",
          currency: prev.data.currency ?? "NOK",
          ...(prev.data.budgetName ? { budgetName: prev.data.budgetName } : {}),
          ...(prev.data.budgetType ? { budgetType: prev.data.budgetType } : {}),
          onboardingComplete:
            prev.data.budgetType === "business"
              ? false
              : current.kind === "household" || current.kind === "local",
        },
      }));
    },
    [],
  );

  const resetToPersonalOnAccountDelete = useCallback(async () => {
    await purgeAllHouseholdCaches();
    try {
      const keys = await AsyncStorage.getAllKeys();
      const localKeys = keys.filter((k) =>
        k.startsWith(LOCAL_BUDGET_STORAGE_PREFIX),
      );
      if (localKeys.length > 0) {
        await AsyncStorage.multiRemove(localKeys);
      }
    } catch {}
    await AsyncStorage.removeItem(LOCAL_BUDGETS_INDEX_KEY).catch(() => {});
    await AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
    await AsyncStorage.removeItem(STORAGE_OWNER_KEY).catch(() => {});
    await AsyncStorage.removeItem(WORKSPACE_STORAGE_KEY).catch(() => {});
    await clearReviewMeta();
    const resetIndex: LocalBudgetSummary[] = [
      { id: LOCAL_DEFAULT_BUDGET_ID, name: "" },
    ];
    localBudgetsRef.current = resetIndex;
    setLocalBudgets(resetIndex);
    setState({ workspace: { kind: "personal" }, data: seed });
  }, [purgeAllHouseholdCaches]);

  return {
    workspace: state.workspace,
    data: state.data,
    localBudgets,
    setData,
    setDataForWorkspace,
    switchWorkspaceLocal,
    getFallbackLocalWorkspace,
    createLocalBudget,
    renameLocalBudgetById,
    deleteLocalBudget,
    readAllLocalBudgetsForMigration,
    markLocalBudgetMigrated,
    readWorkspaceCacheLocal,
    writeWorkspaceCacheLocal,
    updateWorkspaceName,
    removeHouseholdLocalCache,
    purgeAllHouseholdCaches,
    getLocalStorageOwner,
    setLocalStorageOwner,
    ready,
    clearLocalStorage,
    resetToPersonalOnAccountDelete,
  };
}
