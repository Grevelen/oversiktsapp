import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ActiveWorkspace, AppData } from "../domain/types";
import {
  HOUSEHOLD_STORAGE_PREFIX,
  STORAGE_KEY,
  STORAGE_OWNER_KEY,
  WORKSPACE_STORAGE_KEY,
  householdStorageKey,
  migrateAppData,
  parseStoredAppData,
  parseStoredWorkspace,
  seed,
  workspaceKey,
} from "../domain/migrations";

type WorkspaceState = {
  workspace: ActiveWorkspace;
  data: AppData;
};

function storageKeyFor(workspace: ActiveWorkspace): string {
  return workspace.kind === "personal"
    ? STORAGE_KEY
    : householdStorageKey(workspace.householdId);
}

export function useAppStorage() {
  const [state, setState] = useState<WorkspaceState>({
    workspace: { kind: "personal" },
    data: seed,
  });
  const [ready, setReady] = useState(false);

  const stateRef = useRef<WorkspaceState>(state);
  stateRef.current = state;

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rawWs = await AsyncStorage.getItem(WORKSPACE_STORAGE_KEY);
        const restoredWs = parseStoredWorkspace(rawWs);
        const key = storageKeyFor(restoredWs);
        const rawData = await AsyncStorage.getItem(key);
        const restoredData = rawData ? parseStoredAppData(rawData) : null;
        if (active) {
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
      if (current.kind === "personal" && !options?.preserveOwner) {
        await AsyncStorage.removeItem(STORAGE_OWNER_KEY).catch(() => {});
      }
      setState((prev) => ({
        ...prev,
        data: {
          ...seed,
          locale: prev.data.locale ?? "nb",
          currency: prev.data.currency ?? "NOK",
          ...(prev.data.budgetType ? { budgetType: prev.data.budgetType } : {}),
          onboardingComplete:
            prev.data.budgetType === "business"
              ? false
              : current.kind === "household",
        },
      }));
    },
    [],
  );

  const resetToPersonalOnAccountDelete = useCallback(async () => {
    await purgeAllHouseholdCaches();
    await AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
    await AsyncStorage.removeItem(STORAGE_OWNER_KEY).catch(() => {});
    await AsyncStorage.removeItem(WORKSPACE_STORAGE_KEY).catch(() => {});
    setState({ workspace: { kind: "personal" }, data: seed });
  }, [purgeAllHouseholdCaches]);

  return {
    workspace: state.workspace,
    data: state.data,
    setData,
    setDataForWorkspace,
    switchWorkspaceLocal,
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
