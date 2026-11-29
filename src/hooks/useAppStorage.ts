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
  STORAGE_KEY,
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

  const removeHouseholdLocalCache = useCallback(async (householdId: string) => {
    await AsyncStorage.removeItem(householdStorageKey(householdId)).catch(
      () => {},
    );
  }, []);

  const clearLocalStorage = useCallback(async () => {
    const key = storageKeyFor(stateRef.current.workspace);
    await AsyncStorage.removeItem(key).catch(() => {});
    setState((prev) => ({ ...prev, data: seed }));
  }, []);

  const resetToPersonalOnAccountDelete = useCallback(async () => {
    const current = stateRef.current.workspace;
    if (current.kind === "household") {
      await AsyncStorage.removeItem(
        householdStorageKey(current.householdId),
      ).catch(() => {});
    }
    await AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
    await AsyncStorage.removeItem(WORKSPACE_STORAGE_KEY).catch(() => {});
    setState({ workspace: { kind: "personal" }, data: seed });
  }, []);

  return {
    workspace: state.workspace,
    data: state.data,
    setData,
    setDataForWorkspace,
    switchWorkspaceLocal,
    updateWorkspaceName,
    removeHouseholdLocalCache,
    ready,
    clearLocalStorage,
    resetToPersonalOnAccountDelete,
  };
}
