import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";
import type { Session } from "@supabase/supabase-js";
import type {
  ActiveWorkspace,
  AppData,
  CloudSyncStatus,
} from "../domain/types";
import {
  countAppDataItems,
  migrateAppData,
  seed,
  workspaceKey,
} from "../domain/migrations";
import { getFormattingPreferences } from "../domain/formatters";
import {
  acceptGroupInviteCode,
  bootstrapPersonalCloud,
  createHousehold,
  deleteGroup,
  getMyHouseholds,
  leaveHousehold,
  loadHouseholdData,
  loadPersonalCloud,
  removeRealtimeChannel,
  renameGroup,
  saveHouseholdData,
  savePersonalCloud,
  subscribeToHousehold,
  subscribeToPersonalCloud,
  type CloudDataRecord,
  type HouseholdMembership,
} from "../services/householdService";

const SAVE_DEBOUNCE_MS = 350;

const trSync = (nb: string, en: string): string =>
  getFormattingPreferences().locale === "en" ? en : nb;

const serializePayload = (payload: AppData): string =>
  JSON.stringify(migrateAppData(payload));

export type FamilyWorkspaceSummary = {
  id: string;
  name: string;
  role: "owner" | "member";
};

function extractHouseholds(
  rows: HouseholdMembership[],
): FamilyWorkspaceSummary[] {
  const result: FamilyWorkspaceSummary[] = [];
  for (const row of rows) {
    const info = Array.isArray(row.households)
      ? row.households[0]
      : row.households;
    if (info && info.id) {
      result.push({
        id: info.id,
        name: info.name || trSync("Budsjett", "Budget"),
        role: row.role,
      });
    }
  }
  return result;
}

function isAccessRevokedError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const e = error as { code?: string; message?: string };
  const msg = String(e.message || "");
  return (
    e.code === "PGRST116" ||
    msg.includes("Access denied") ||
    msg.includes("Not a member")
  );
}

type UseCloudSyncParams = {
  ready: boolean;
  authReady: boolean;
  session: Session | null;
  workspace: ActiveWorkspace;
  data: AppData;
  setDataForWorkspace: (expectedKey: string, next: AppData) => void;
  switchWorkspaceLocal: (
    next: ActiveWorkspace,
    overrideData?: AppData,
  ) => Promise<AppData>;
  readWorkspaceCacheLocal: (target: ActiveWorkspace) => Promise<AppData>;
  writeWorkspaceCacheLocal: (
    target: ActiveWorkspace,
    next: AppData,
  ) => Promise<void>;
  removeHouseholdLocalCache: (householdId: string) => Promise<void>;
  purgeAllHouseholdCaches: () => Promise<void>;
  getLocalStorageOwner: () => Promise<string | null>;
  setLocalStorageOwner: (userId: string | null) => Promise<void>;
  updateWorkspaceName: (householdId: string, nextName: string) => Promise<void>;
  onConflictOverwrite?: (overwrittenLocal: AppData) => void;
  onAccessRevoked?: (householdName: string) => void;
};

export function useCloudSync({
  ready,
  authReady,
  session,
  workspace,
  data,
  setDataForWorkspace,
  switchWorkspaceLocal,
  readWorkspaceCacheLocal,
  writeWorkspaceCacheLocal,
  removeHouseholdLocalCache,
  purgeAllHouseholdCaches,
  getLocalStorageOwner,
  setLocalStorageOwner,
  updateWorkspaceName,
  onConflictOverwrite,
  onAccessRevoked,
}: UseCloudSyncParams) {
  const [cloudEnabled, setCloudEnabled] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] =
    useState<CloudSyncStatus>("off");
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [switchingWorkspace, setSwitchingWorkspace] = useState(false);
  const [households, setHouseholds] = useState<FamilyWorkspaceSummary[]>([]);

  const activeWorkspaceKey = workspaceKey(workspace);

  const workspaceRef = useRef<ActiveWorkspace>(workspace);
  const workspaceKeyRef = useRef<string>(activeWorkspaceKey);
  const workspaceEpochRef = useRef<number>(0);
  const revisionRef = useRef<number | null>(null);
  const lastSyncedJsonRef = useRef<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const inFlightPromiseRef = useRef<Promise<void> | null>(null);
  const queuedPayloadRef = useRef<AppData | null>(null);
  const latestDataRef = useRef<AppData>(data);
  const prefetchedRecordRef = useRef<{
    householdId: string;
    record: CloudDataRecord;
  } | null>(null);
  const conflictCbRef = useRef(onConflictOverwrite);
  const revokedCbRef = useRef(onAccessRevoked);

  workspaceRef.current = workspace;
  workspaceKeyRef.current = activeWorkspaceKey;
  latestDataRef.current = data;
  conflictCbRef.current = onConflictOverwrite;
  revokedCbRef.current = onAccessRevoked;

  const clearPendingSyncState = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    queuedPayloadRef.current = null;
    revisionRef.current = null;
    lastSyncedJsonRef.current = null;
  }, []);

  const refreshHouseholds = useCallback(async () => {
    if (!session) {
      setHouseholds([]);
      return [];
    }
    try {
      const rows = await getMyHouseholds();
      const parsed = extractHouseholds(rows);
      setHouseholds(parsed);
      const ws = workspaceRef.current;
      if (ws.kind === "household") {
        const match = parsed.find((h) => h.id === ws.householdId);
        if (match && match.name !== ws.name) {
          void updateWorkspaceName(ws.householdId, match.name);
        }
      }
      return parsed;
    } catch {
      return [];
    }
  }, [session, updateWorkspaceName]);

  useEffect(() => {
    if (!ready || !authReady || !session) {
      if (authReady && !session) setHouseholds([]);
      return;
    }
    void refreshHouseholds();
  }, [ready, authReady, session?.user.id, refreshHouseholds]);

  // Safety invariant: when auth is confirmed signed-out (never during cold boot),
  // return to personal workspace and purge all shared household caches from device.
  useEffect(() => {
    if (!ready || !authReady || session) return;
    if (workspace.kind === "household") {
      workspaceEpochRef.current += 1;
      clearPendingSyncState();
      void switchWorkspaceLocal({ kind: "personal" }).finally(() => {
        void purgeAllHouseholdCaches();
      });
    } else {
      void purgeAllHouseholdCaches();
    }
  }, [
    ready,
    authReady,
    session,
    workspace.kind,
    clearPendingSyncState,
    switchWorkspaceLocal,
    purgeAllHouseholdCaches,
  ]);

  const applyRemoteRecord = useCallback(
    (record: CloudDataRecord, expectedKey: string, expectedEpoch: number) => {
      if (
        workspaceKeyRef.current !== expectedKey ||
        workspaceEpochRef.current !== expectedEpoch
      ) {
        return;
      }
      const migrated = migrateAppData(record.payload);
      revisionRef.current = record.revision;
      lastSyncedJsonRef.current = serializePayload(migrated);
      setDataForWorkspace(expectedKey, migrated);
      setCloudEnabled(true);
      setCloudSyncStatus("synced");
      setLastCloudSyncAt(new Date());
    },
    [setDataForWorkspace],
  );

  const handleRevokedHousehold = useCallback(
    async (householdId: string, householdName: string) => {
      workspaceEpochRef.current += 1;
      clearPendingSyncState();
      // Switch locally to personal FIRST so outgoing household isn't re-persisted after deletion.
      await switchWorkspaceLocal({ kind: "personal" });
      await removeHouseholdLocalCache(householdId);
      void refreshHouseholds();
      revokedCbRef.current?.(householdName);
    },
    [
      clearPendingSyncState,
      switchWorkspaceLocal,
      removeHouseholdLocalCache,
      refreshHouseholds,
    ],
  );

  const flushSaveQueue = useCallback(async () => {
    if (inFlightRef.current) {
      await inFlightPromiseRef.current;
      return;
    }
    if (revisionRef.current === null) return;

    const targetWs = workspaceRef.current;
    const targetKey = workspaceKeyRef.current;
    const targetEpoch = workspaceEpochRef.current;
    const nextPayload = queuedPayloadRef.current;
    if (!nextPayload) return;

    const nextJson = serializePayload(nextPayload);
    if (nextJson === lastSyncedJsonRef.current) {
      queuedPayloadRef.current = null;
      if (
        workspaceKeyRef.current === targetKey &&
        workspaceEpochRef.current === targetEpoch
      ) {
        setCloudSyncStatus("synced");
      }
      return;
    }

    queuedPayloadRef.current = null;
    inFlightRef.current = true;
    setCloudSyncStatus("uploading");

    const runSave = (async () => {
      try {
        const saved =
          targetWs.kind === "personal"
            ? await savePersonalCloud(nextPayload, revisionRef.current!)
            : await saveHouseholdData(
                targetWs.householdId,
                nextPayload,
                revisionRef.current!,
              );

        if (
          workspaceKeyRef.current !== targetKey ||
          workspaceEpochRef.current !== targetEpoch
        ) {
          return;
        }

        revisionRef.current = saved.revision;
        lastSyncedJsonRef.current = serializePayload(saved.payload);
        setLastCloudSyncAt(new Date());

        if (!queuedPayloadRef.current) {
          setCloudSyncStatus("synced");
        }
      } catch (error: unknown) {
        if (
          workspaceKeyRef.current !== targetKey ||
          workspaceEpochRef.current !== targetEpoch
        ) {
          return;
        }

        if (targetWs.kind === "household" && isAccessRevokedError(error)) {
          queuedPayloadRef.current = null;
          await handleRevokedHousehold(targetWs.householdId, targetWs.name);
          return;
        }

        const message = error instanceof Error ? error.message : String(error);
        if (message.includes("Revision conflict")) {
          try {
            const latest =
              targetWs.kind === "personal"
                ? await loadPersonalCloud()
                : await loadHouseholdData(targetWs.householdId);
            if (
              workspaceKeyRef.current !== targetKey ||
              workspaceEpochRef.current !== targetEpoch
            ) {
              return;
            }
            const overwritten = latestDataRef.current;
            applyRemoteRecord(latest, targetKey, targetEpoch);
            queuedPayloadRef.current = null;
            conflictCbRef.current?.(overwritten);
          } catch {
            if (
              workspaceKeyRef.current === targetKey &&
              workspaceEpochRef.current === targetEpoch
            ) {
              setCloudSyncStatus("error");
            }
          }
        } else {
          setCloudSyncStatus("error");
        }
      } finally {
        inFlightRef.current = false;
        inFlightPromiseRef.current = null;
      }
    })();

    inFlightPromiseRef.current = runSave;
    await runSave;

    if (
      queuedPayloadRef.current &&
      workspaceKeyRef.current === targetKey &&
      workspaceEpochRef.current === targetEpoch
    ) {
      await flushSaveQueue();
    }
  }, [applyRemoteRecord, handleRevokedHousehold]);

  // Bootstrap / load whenever user or active workspace changes.
  useEffect(() => {
    if (!ready || !authReady || !session) {
      setCloudEnabled(false);
      setCloudSyncStatus("off");
      clearPendingSyncState();
      return;
    }

    let active = true;
    const expectedKey = activeWorkspaceKey;
    const expectedEpoch = (workspaceEpochRef.current += 1);
    clearPendingSyncState();
    setCloudEnabled(false);
    setCloudSyncStatus("loading");

    const loadInitial = async (): Promise<CloudDataRecord> => {
      if (workspace.kind === "personal") {
        const localOwner = await getLocalStorageOwner();
        const isDifferentUser =
          localOwner !== null && localOwner !== session.user.id;
        if (isDifferentUser) {
          await purgeAllHouseholdCaches();
        }
        const initialPayload = isDifferentUser ? seed : latestDataRef.current;
        const record = await bootstrapPersonalCloud(initialPayload);
        await setLocalStorageOwner(session.user.id);
        return record;
      }
      const prefetched = prefetchedRecordRef.current;
      if (prefetched && prefetched.householdId === workspace.householdId) {
        prefetchedRecordRef.current = null;
        return prefetched.record;
      }
      return loadHouseholdData(workspace.householdId);
    };

    loadInitial()
      .then((record) => {
        if (
          !active ||
          workspaceKeyRef.current !== expectedKey ||
          workspaceEpochRef.current !== expectedEpoch
        ) {
          return;
        }
        applyRemoteRecord(record, expectedKey, expectedEpoch);
      })
      .catch((error: unknown) => {
        if (
          !active ||
          workspaceKeyRef.current !== expectedKey ||
          workspaceEpochRef.current !== expectedEpoch
        ) {
          return;
        }
        if (workspace.kind === "household" && isAccessRevokedError(error)) {
          void handleRevokedHousehold(workspace.householdId, workspace.name);
          return;
        }
        setCloudEnabled(false);
        setCloudSyncStatus("error");
      });

    return () => {
      active = false;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [
    ready,
    authReady,
    session?.user.id,
    activeWorkspaceKey,
    applyRemoteRecord,
    clearPendingSyncState,
    handleRevokedHousehold,
    getLocalStorageOwner,
    purgeAllHouseholdCaches,
    setLocalStorageOwner,
  ]);

  // Attach Realtime subscription whenever cloud sync is enabled (including after offline recovery).
  useEffect(() => {
    if (!ready || !authReady || !session || !cloudEnabled) return;

    let active = true;
    const expectedKey = activeWorkspaceKey;
    const expectedEpoch = workspaceEpochRef.current;
    const targetWs = workspaceRef.current;

    const handleRealtime = (next: CloudDataRecord) => {
      if (
        !active ||
        workspaceKeyRef.current !== expectedKey ||
        workspaceEpochRef.current !== expectedEpoch
      ) {
        return;
      }
      if (next.revision <= (revisionRef.current ?? -1)) return;
      if (inFlightRef.current || queuedPayloadRef.current) return;
      const localJson = serializePayload(latestDataRef.current);
      if (
        lastSyncedJsonRef.current !== null &&
        localJson !== lastSyncedJsonRef.current
      ) {
        conflictCbRef.current?.(latestDataRef.current);
      }
      applyRemoteRecord(next, expectedKey, expectedEpoch);
    };

    const channel =
      targetWs.kind === "personal"
        ? subscribeToPersonalCloud(session.user.id, handleRealtime)
        : subscribeToHousehold(targetWs.householdId, handleRealtime);

    return () => {
      active = false;
      void removeRealtimeChannel(channel);
    };
  }, [
    ready,
    authReady,
    session?.user.id,
    activeWorkspaceKey,
    cloudEnabled,
    applyRemoteRecord,
  ]);

  // Debounced, serialized upload whenever local data diverges from last synced snapshot.
  useEffect(() => {
    if (!ready || !authReady || !session || !cloudEnabled || switchingWorkspace) {
      return;
    }
    if (revisionRef.current === null) return;

    const currentJson = serializePayload(data);
    if (currentJson === lastSyncedJsonRef.current) return;

    queuedPayloadRef.current = data;
    setCloudSyncStatus("uploading");

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      void flushSaveQueue();
    }, SAVE_DEBOUNCE_MS);

    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [
    data,
    ready,
    authReady,
    session?.user.id,
    cloudEnabled,
    switchingWorkspace,
    activeWorkspaceKey,
    flushSaveQueue,
  ]);

  // Foreground sync safety net: when returning to the app, fetch latest revision if idle.
  useEffect(() => {
    if (!ready || !authReady || !session || !cloudEnabled) return;
    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState !== "active") return;
      if (inFlightRef.current || queuedPayloadRef.current) return;
      const targetWs = workspaceRef.current;
      const targetKey = workspaceKeyRef.current;
      const targetEpoch = workspaceEpochRef.current;
      const fetchLatest =
        targetWs.kind === "personal"
          ? loadPersonalCloud()
          : loadHouseholdData(targetWs.householdId);
      fetchLatest
        .then((latest) => {
          if (
            workspaceKeyRef.current !== targetKey ||
            workspaceEpochRef.current !== targetEpoch
          ) {
            return;
          }
          if (latest.revision > (revisionRef.current ?? -1)) {
            applyRemoteRecord(latest, targetKey, targetEpoch);
          }
        })
        .catch((error: unknown) => {
          if (
            workspaceKeyRef.current !== targetKey ||
            workspaceEpochRef.current !== targetEpoch
          ) {
            return;
          }
          if (targetWs.kind === "household" && isAccessRevokedError(error)) {
            void handleRevokedHousehold(targetWs.householdId, targetWs.name);
          }
        });
    };
    const sub = AppState.addEventListener("change", handleAppState);
    return () => sub.remove();
  }, [
    ready,
    authReady,
    session?.user.id,
    cloudEnabled,
    applyRemoteRecord,
    handleRevokedHousehold,
  ]);

  const flushPendingBeforeSwitch = useCallback(async () => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (inFlightPromiseRef.current) {
      await inFlightPromiseRef.current;
    }
    if (
      session &&
      cloudEnabled &&
      revisionRef.current !== null &&
      serializePayload(latestDataRef.current) !== lastSyncedJsonRef.current
    ) {
      queuedPayloadRef.current = latestDataRef.current;
      await flushSaveQueue();
    }
  }, [session, cloudEnabled, flushSaveQueue]);

  const switchWorkspace = useCallback(
    async (next: ActiveWorkspace) => {
      const nextKey = workspaceKey(next);
      if (nextKey === workspaceKeyRef.current) return;

      setSwitchingWorkspace(true);
      try {
        await flushPendingBeforeSwitch();

        if (next.kind === "household") {
          // Fetch BEFORE clearing current sync refs so failures never brick current workspace sync.
          const record = await loadHouseholdData(next.householdId);
          prefetchedRecordRef.current = {
            householdId: next.householdId,
            record,
          };
          workspaceEpochRef.current += 1;
          clearPendingSyncState();
          await switchWorkspaceLocal(next, record.payload);
        } else {
          prefetchedRecordRef.current = null;
          workspaceEpochRef.current += 1;
          clearPendingSyncState();
          await switchWorkspaceLocal(next);
        }
      } finally {
        setSwitchingWorkspace(false);
      }
    },
    [flushPendingBeforeSwitch, clearPendingSyncState, switchWorkspaceLocal],
  );

  const createAndActivateHousehold = useCallback(
    async (name: string, seedMode: "current" | "empty"): Promise<string> => {
      const trimmed = name.trim();
      if (!trimmed) {
        throw new Error(
          trSync(
            "Skriv inn et navn på budsjettet.",
            "Enter a name for the budget.",
          ),
        );
      }
      setSwitchingWorkspace(true);
      try {
        await flushPendingBeforeSwitch();
        const current = latestDataRef.current;
        const initialPayload: AppData =
          seedMode === "current"
            ? { ...migrateAppData(current), onboardingComplete: true }
            : {
                ...seed,
                onboardingComplete: true,
                locale: current.locale ?? "nb",
                currency: current.currency ?? "NOK",
              };
        const id = await createHousehold(trimmed, initialPayload);
        const record = await loadHouseholdData(id);
        prefetchedRecordRef.current = { householdId: id, record };
        workspaceEpochRef.current += 1;
        clearPendingSyncState();
        await switchWorkspaceLocal(
          { kind: "household", householdId: id, name: trimmed },
          record.payload,
        );
        void refreshHouseholds();
        return id;
      } finally {
        setSwitchingWorkspace(false);
      }
    },
    [
      flushPendingBeforeSwitch,
      clearPendingSyncState,
      switchWorkspaceLocal,
      refreshHouseholds,
    ],
  );

  const joinAndActivateHousehold = useCallback(
    async (code: string): Promise<{ householdId: string; name: string }> => {
      setSwitchingWorkspace(true);
      try {
        await flushPendingBeforeSwitch();
        const householdId = await acceptGroupInviteCode(code);
        const updatedList = await refreshHouseholds();
        const matched = updatedList.find((h) => h.id === householdId);
        const name = matched?.name || trSync("Budsjett", "Budget");

        const record = await loadHouseholdData(householdId);
        const joinedRecord = record.payload.onboardingComplete
          ? record
          : {
              ...record,
              payload: { ...record.payload, onboardingComplete: true },
            };
        prefetchedRecordRef.current = { householdId, record: joinedRecord };
        workspaceEpochRef.current += 1;
        clearPendingSyncState();
        await switchWorkspaceLocal(
          { kind: "household", householdId, name },
          joinedRecord.payload,
        );
        return { householdId, name };
      } finally {
        setSwitchingWorkspace(false);
      }
    },
    [
      flushPendingBeforeSwitch,
      refreshHouseholds,
      clearPendingSyncState,
      switchWorkspaceLocal,
    ],
  );

  const leaveFamily = useCallback(
    async (householdId: string) => {
      const isCurrent =
        workspaceRef.current.kind === "household" &&
        workspaceRef.current.householdId === householdId;
      setSwitchingWorkspace(true);
      try {
        if (isCurrent && inFlightPromiseRef.current) {
          await inFlightPromiseRef.current;
        }
        await leaveHousehold(householdId);
        if (isCurrent) {
          workspaceEpochRef.current += 1;
          clearPendingSyncState();
          await switchWorkspaceLocal({ kind: "personal" });
        }
        await removeHouseholdLocalCache(householdId);
        await refreshHouseholds();
      } finally {
        setSwitchingWorkspace(false);
      }
    },
    [
      clearPendingSyncState,
      switchWorkspaceLocal,
      removeHouseholdLocalCache,
      refreshHouseholds,
    ],
  );

  const deleteFamily = useCallback(
    async (householdId: string) => {
      const isCurrent =
        workspaceRef.current.kind === "household" &&
        workspaceRef.current.householdId === householdId;
      setSwitchingWorkspace(true);
      try {
        if (isCurrent && inFlightPromiseRef.current) {
          await inFlightPromiseRef.current;
        }
        await deleteGroup(householdId);
        if (isCurrent) {
          workspaceEpochRef.current += 1;
          clearPendingSyncState();
          await switchWorkspaceLocal({ kind: "personal" });
        }
        await removeHouseholdLocalCache(householdId);
        await refreshHouseholds();
      } finally {
        setSwitchingWorkspace(false);
      }
    },
    [
      clearPendingSyncState,
      switchWorkspaceLocal,
      removeHouseholdLocalCache,
      refreshHouseholds,
    ],
  );

  const renameFamily = useCallback(
    async (householdId: string, nextName: string) => {
      const trimmed = nextName.trim();
      if (!trimmed) return;
      await renameGroup(householdId, trimmed);
      await updateWorkspaceName(householdId, trimmed);
      await refreshHouseholds();
    },
    [updateWorkspaceName, refreshHouseholds],
  );

  const refreshPersonalCloud = useCallback(async () => {
    if (!session || !cloudEnabled) return null;
    const targetWs = workspaceRef.current;
    const targetKey = workspaceKeyRef.current;
    const targetEpoch = workspaceEpochRef.current;
    setCloudSyncStatus("loading");
    try {
      await flushPendingBeforeSwitch();
      const latest =
        targetWs.kind === "personal"
          ? await loadPersonalCloud()
          : await loadHouseholdData(targetWs.householdId);
      const localJson = serializePayload(latestDataRef.current);
      if (
        lastSyncedJsonRef.current !== null &&
        localJson !== lastSyncedJsonRef.current &&
        localJson !== serializePayload(latest.payload)
      ) {
        conflictCbRef.current?.(latestDataRef.current);
      }
      applyRemoteRecord(latest, targetKey, targetEpoch);
      return {
        itemCount: countAppDataItems(latest.payload),
        revision: latest.revision,
      };
    } catch (error: unknown) {
      if (
        workspaceKeyRef.current === targetKey &&
        workspaceEpochRef.current === targetEpoch &&
        targetWs.kind === "household" &&
        isAccessRevokedError(error)
      ) {
        await handleRevokedHousehold(targetWs.householdId, targetWs.name);
        return null;
      }
      throw error;
    }
  }, [
    session,
    cloudEnabled,
    flushPendingBeforeSwitch,
    applyRemoteRecord,
    handleRevokedHousehold,
  ]);

  const activatePersonalCloud = useCallback(async () => {
    if (!session) throw new Error("Du må være innlogget.");
    const targetWs = workspaceRef.current;
    const targetKey = workspaceKeyRef.current;
    const targetEpoch = workspaceEpochRef.current;
    setCloudSyncStatus("loading");
    try {
      let record: CloudDataRecord;
      if (targetWs.kind === "personal") {
        const localOwner = await getLocalStorageOwner();
        const isDifferentUser =
          localOwner !== null && localOwner !== session.user.id;
        if (isDifferentUser) {
          await purgeAllHouseholdCaches();
        }
        record = await bootstrapPersonalCloud(
          isDifferentUser ? seed : latestDataRef.current,
        );
        await setLocalStorageOwner(session.user.id);
      } else {
        record = await loadHouseholdData(targetWs.householdId);
      }
      applyRemoteRecord(record, targetKey, targetEpoch);
    } catch (error: unknown) {
      if (
        workspaceKeyRef.current === targetKey &&
        workspaceEpochRef.current === targetEpoch &&
        targetWs.kind === "household" &&
        isAccessRevokedError(error)
      ) {
        await handleRevokedHousehold(targetWs.householdId, targetWs.name);
        return;
      }
      throw error;
    }
  }, [
    session,
    applyRemoteRecord,
    handleRevokedHousehold,
    getLocalStorageOwner,
    purgeAllHouseholdCaches,
    setLocalStorageOwner,
  ]);

  const pullToRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      if (session) {
        if (cloudEnabled) {
          await refreshPersonalCloud();
        } else {
          await activatePersonalCloud();
        }
        void refreshHouseholds();
      }
    } catch {
      setCloudSyncStatus("error");
    } finally {
      setRefreshing(false);
    }
  }, [
    refreshing,
    session,
    cloudEnabled,
    refreshPersonalCloud,
    activatePersonalCloud,
    refreshHouseholds,
  ]);

  const mutateOtherWorkspace = useCallback(
    async (
      target: ActiveWorkspace,
      mutator: (prev: AppData) => AppData,
    ): Promise<void> => {
      if (session) {
        const loadTarget = () =>
          target.kind === "personal"
            ? loadPersonalCloud()
            : loadHouseholdData(target.householdId);
        const saveTarget = (payload: AppData, revision: number) =>
          target.kind === "personal"
            ? savePersonalCloud(payload, revision)
            : saveHouseholdData(target.householdId, payload, revision);

        let record = await loadTarget();
        let nextPayload = migrateAppData(mutator(migrateAppData(record.payload)));
        try {
          const saved = await saveTarget(nextPayload, record.revision);
          await writeWorkspaceCacheLocal(target, saved.payload);
        } catch (error: unknown) {
          // Retry once against latest revision on optimistic-lock conflict.
          const msg =
            error && typeof error === "object" && "message" in error
              ? String((error as { message?: unknown }).message || "")
              : "";
          if (msg.toLowerCase().includes("conflict")) {
            record = await loadTarget();
            nextPayload = migrateAppData(
              mutator(migrateAppData(record.payload)),
            );
            const saved = await saveTarget(nextPayload, record.revision);
            await writeWorkspaceCacheLocal(target, saved.payload);
          } else {
            throw error;
          }
        }
        return;
      }

      const localPrev = await readWorkspaceCacheLocal(target);
      const localNext = migrateAppData(mutator(localPrev));
      await writeWorkspaceCacheLocal(target, localNext);
    },
    [session, readWorkspaceCacheLocal, writeWorkspaceCacheLocal],
  );

  const disconnectCloudState = useCallback(() => {
    workspaceEpochRef.current += 1;
    clearPendingSyncState();
    setCloudEnabled(false);
    setCloudSyncStatus("off");
    setLastCloudSyncAt(null);
    setHouseholds([]);
  }, [clearPendingSyncState]);

  return {
    personalCloudEnabled: cloudEnabled,
    cloudSyncStatus,
    lastCloudSyncAt,
    refreshing,
    switchingWorkspace,
    households,
    refreshHouseholds,
    switchWorkspace,
    mutateOtherWorkspace,
    createAndActivateHousehold,
    joinAndActivateHousehold,
    leaveFamily,
    deleteFamily,
    renameFamily,
    refreshPersonalCloud,
    activatePersonalCloud,
    pullToRefresh,
    disconnectCloudState,
  };
}
