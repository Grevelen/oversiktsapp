import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";
import type { Session } from "@supabase/supabase-js";
import type {
  ActiveWorkspace,
  AppData,
  BudgetType,
  CloudSyncStatus,
} from "../domain/types";
import {
  LOCAL_DEFAULT_BUDGET_ID,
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
  loadPersonalCloudMaybe,
  removeRealtimeChannel,
  renameGroup,
  saveHouseholdData,
  savePersonalCloud,
  subscribeToHousehold,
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

export function extractHouseholds(
  rows: HouseholdMembership[],
  currentUserId?: string,
): FamilyWorkspaceSummary[] {
  const result: FamilyWorkspaceSummary[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (currentUserId && row.user_id && row.user_id !== currentUserId) {
      continue;
    }
    const info = Array.isArray(row.households)
      ? row.households[0]
      : row.households;
    if (info && info.id && !seen.has(info.id)) {
      seen.add(info.id);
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

function hasMeaningfulBudgetContent(payload: AppData): boolean {
  return countAppDataItems(payload) > 0 || payload.people.length > 0;
}

function pickUniqueBudgetName(
  desired: string,
  existing: FamilyWorkspaceSummary[],
): string {
  const base = desired.trim() || trSync("Privat", "Personal");
  const existingLower = new Set(existing.map((h) => h.name.trim().toLowerCase()));
  if (!existingLower.has(base.toLowerCase())) return base;
  let counter = 2;
  while (existingLower.has(`${base} ${counter}`.toLowerCase())) {
    counter += 1;
  }
  return `${base} ${counter}`;
}

function stripLegacyMigrationFields(payload: AppData): AppData {
  const migrated = migrateAppData(payload);
  const { budgetName: _bn, migratedToHouseholdId: _mig, ...clean } = migrated;
  return clean;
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
  getFallbackLocalWorkspace?: () => ActiveWorkspace;
  readAllLocalBudgetsForMigration?: () => Promise<
    { id: string; name: string; data: AppData }[]
  >;
  markLocalBudgetMigrated?: (
    localId: string,
    householdId: string,
  ) => Promise<void>;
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
  getFallbackLocalWorkspace,
  readAllLocalBudgetsForMigration,
  markLocalBudgetMigrated,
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
  const [unifiedReadyUserId, setUnifiedReadyUserId] = useState<string | null>(
    null,
  );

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
  const unifyingPromiseRef = useRef<Promise<void> | null>(null);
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
      const rows = await getMyHouseholds(session.user.id);
      const parsed = extractHouseholds(rows, session.user.id);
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

  const markLegacyPersonalMigrated = useCallback(
    async (
      personalRecord: CloudDataRecord | null,
      targetHouseholdId: string,
    ) => {
      try {
        if (personalRecord) {
          await savePersonalCloud(
            {
              ...personalRecord.payload,
              migratedToHouseholdId: targetHouseholdId,
            },
            personalRecord.revision,
          );
        } else {
          const created = await bootstrapPersonalCloud({
            ...seed,
            onboardingComplete: true,
            migratedToHouseholdId: targetHouseholdId,
          });
          if (!created.payload.migratedToHouseholdId) {
            await savePersonalCloud(
              {
                ...created.payload,
                migratedToHouseholdId: targetHouseholdId,
              },
              created.revision,
            );
          }
        }
      } catch {
        // Best-effort migration marker; never block activating the budget.
      }
    },
    [],
  );

  const ensureUnifiedBudgets = useCallback(async (): Promise<void> => {
    if (!session) return;
    if (unifyingPromiseRef.current) {
      await unifyingPromiseRef.current;
      return;
    }

    const userId = session.user.id;
    const run = (async () => {
      const localOwner = await getLocalStorageOwner();
      const isDifferentUser = localOwner !== null && localOwner !== userId;
      if (isDifferentUser) {
        await purgeAllHouseholdCaches();
      }

      const [rows, personalRecord] = await Promise.all([
        getMyHouseholds(userId),
        loadPersonalCloudMaybe().catch(() => null),
      ]);

      let parsed = extractHouseholds(rows, userId);
      const alreadyMigrated = Boolean(
        personalRecord?.payload?.migratedToHouseholdId,
      );

      let localPersonalData: AppData = seed;
      if (!isDifferentUser && !alreadyMigrated) {
        localPersonalData = await readWorkspaceCacheLocal({ kind: "personal" });
      }

      const sourceData: AppData = (() => {
        if (personalRecord && !alreadyMigrated) {
          if (hasMeaningfulBudgetContent(personalRecord.payload)) {
            return personalRecord.payload;
          }
          if (hasMeaningfulBudgetContent(localPersonalData)) {
            return localPersonalData;
          }
          return personalRecord.payload;
        }
        return !isDifferentUser && !alreadyMigrated ? localPersonalData : seed;
      })();

      const hasPersonalContent =
        !alreadyMigrated && hasMeaningfulBudgetContent(sourceData);
      const currentWs = workspaceRef.current;

      let targetWorkspace: ActiveWorkspace | null = null;
      let targetPrefetched: {
        householdId: string;
        record: CloudDataRecord;
      } | null = null;

      if (parsed.length === 0) {
        // No regular budgets yet: create the user's first unified budget (preserving any local/legacy personal data).
        const desiredName =
          sourceData.budgetName?.trim() || trSync("Privat", "Personal");
        const initialPayload = stripLegacyMigrationFields(sourceData);
        const newId = await createHousehold(desiredName, initialPayload);
        await markLegacyPersonalMigrated(personalRecord, newId);
        await markLocalBudgetMigrated?.(LOCAL_DEFAULT_BUDGET_ID, newId);
        const record = await loadHouseholdData(newId);
        parsed = [{ id: newId, name: desiredName, role: "owner" }];
        targetWorkspace = {
          kind: "household",
          householdId: newId,
          name: desiredName,
        };
        targetPrefetched = { householdId: newId, record };
      } else if (hasPersonalContent) {
        // User has existing budgets AND non-empty legacy personal data:
        // convert legacy personal data once into a normal budget (renameable, shareable, deletable).
        const desiredName = pickUniqueBudgetName(
          sourceData.budgetName?.trim() || trSync("Privat", "Personal"),
          parsed,
        );
        const cleanPayload = {
          ...stripLegacyMigrationFields(sourceData),
          onboardingComplete: true,
        };
        const newId = await createHousehold(desiredName, cleanPayload);
        await markLegacyPersonalMigrated(personalRecord, newId);
        await markLocalBudgetMigrated?.(LOCAL_DEFAULT_BUDGET_ID, newId);
        parsed = extractHouseholds(await getMyHouseholds(userId), userId);
        if (currentWs.kind === "personal") {
          const record = await loadHouseholdData(newId);
          targetWorkspace = {
            kind: "household",
            householdId: newId,
            name: desiredName,
          };
          targetPrefetched = { householdId: newId, record };
        }
      } else {
        // Existing budgets exist and legacy personal budget is empty or already migrated:
        // silently retire legacy personal budget and open an existing budget if currently on personal.
        if (!alreadyMigrated && personalRecord) {
          await markLegacyPersonalMigrated(personalRecord, parsed[0].id);
        }
        const currentStillValid =
          currentWs.kind === "household" &&
          parsed.some((h) => h.id === currentWs.householdId);
        if (!currentStillValid) {
          const fallback = parsed[0];
          const record = await loadHouseholdData(fallback.id);
          targetWorkspace = {
            kind: "household",
            householdId: fallback.id,
            name: fallback.name,
          };
          targetPrefetched = { householdId: fallback.id, record };
        }
      }

      // Also migrate any additional local budgets created while signed out so nothing is lost on sign-in.
      if (!isDifferentUser && readAllLocalBudgetsForMigration) {
        const allLocal = await readAllLocalBudgetsForMigration();
        const extraUnmigrated = allLocal.filter(
          (b) =>
            b.id !== LOCAL_DEFAULT_BUDGET_ID &&
            !b.data.migratedToHouseholdId &&
            (hasMeaningfulBudgetContent(b.data) ||
              b.data.budgetType === "business" ||
              Boolean(b.name.trim())),
        );
        for (const extra of extraUnmigrated) {
          const desiredName = pickUniqueBudgetName(
            extra.name.trim() ||
              extra.data.budgetName?.trim() ||
              trSync("Budsjett", "Budget"),
            parsed,
          );
          const cleanPayload = {
            ...stripLegacyMigrationFields(extra.data),
            onboardingComplete: true,
          };
          const newId = await createHousehold(desiredName, cleanPayload);
          await markLocalBudgetMigrated?.(extra.id, newId);
          parsed = [...parsed, { id: newId, name: desiredName, role: "owner" }];
          if (currentWs.kind === "local" && currentWs.localId === extra.id) {
            const record = await loadHouseholdData(newId);
            targetWorkspace = {
              kind: "household",
              householdId: newId,
              name: desiredName,
            };
            targetPrefetched = { householdId: newId, record };
          }
        }
        if (extraUnmigrated.length > 0) {
          parsed = extractHouseholds(await getMyHouseholds(userId), userId);
        }
      }

      await setLocalStorageOwner(userId);
      setHouseholds(parsed);

      if (targetWorkspace && targetPrefetched) {
        prefetchedRecordRef.current = targetPrefetched;
        workspaceEpochRef.current += 1;
        clearPendingSyncState();
        await switchWorkspaceLocal(
          targetWorkspace,
          targetPrefetched.record.payload,
        );
      } else if (currentWs.kind === "household") {
        const match = parsed.find((h) => h.id === currentWs.householdId);
        if (match && match.name !== currentWs.name) {
          void updateWorkspaceName(currentWs.householdId, match.name);
        }
      }

      setUnifiedReadyUserId(userId);
    })();

    unifyingPromiseRef.current = run;
    try {
      await run;
    } finally {
      if (unifyingPromiseRef.current === run) {
        unifyingPromiseRef.current = null;
      }
    }
  }, [
    session,
    getLocalStorageOwner,
    purgeAllHouseholdCaches,
    readWorkspaceCacheLocal,
    readAllLocalBudgetsForMigration,
    markLocalBudgetMigrated,
    markLegacyPersonalMigrated,
    setLocalStorageOwner,
    clearPendingSyncState,
    switchWorkspaceLocal,
    updateWorkspaceName,
  ]);

  // Run one-time unified budget bootstrap/migration whenever a signed-in user starts up.
  useEffect(() => {
    if (!ready || !authReady) return;
    if (!session) {
      setUnifiedReadyUserId(null);
      setHouseholds([]);
      return;
    }
    if (unifiedReadyUserId === session.user.id) return;

    let active = true;
    setCloudEnabled(false);
    setCloudSyncStatus("loading");

    ensureUnifiedBudgets().catch(() => {
      if (!active) return;
      setCloudEnabled(false);
      setCloudSyncStatus("error");
    });

    return () => {
      active = false;
    };
  }, [ready, authReady, session?.user.id, unifiedReadyUserId, ensureUnifiedBudgets]);

  // Safety invariant: when auth is confirmed signed-out (never during cold boot),
  // return to local workspace and purge all shared household caches from device.
  useEffect(() => {
    if (!ready || !authReady || session) return;
    if (workspace.kind === "household") {
      workspaceEpochRef.current += 1;
      clearPendingSyncState();
      const fallbackLocal = getFallbackLocalWorkspace?.() ?? {
        kind: "personal" as const,
      };
      void switchWorkspaceLocal(fallbackLocal).finally(() => {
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
    getFallbackLocalWorkspace,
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

  const activateFallbackBudgetAfterRemoval = useCallback(
    async (removedHouseholdId: string) => {
      const updatedList = await refreshHouseholds();
      const remaining = updatedList.filter((h) => h.id !== removedHouseholdId);

      if (remaining.length > 0) {
        const next = remaining[0];
        const record = await loadHouseholdData(next.id);
        prefetchedRecordRef.current = { householdId: next.id, record };
        workspaceEpochRef.current += 1;
        clearPendingSyncState();
        await switchWorkspaceLocal(
          { kind: "household", householdId: next.id, name: next.name },
          record.payload,
        );
        return;
      }

      // If the user removed their very last budget, create a fresh empty unified budget automatically.
      const current = latestDataRef.current;
      const defaultName = trSync("Privat", "Personal");
      const freshPayload: AppData = {
        ...seed,
        onboardingComplete: true,
        locale: current.locale ?? "nb",
        currency: current.currency ?? "NOK",
      };
      const newId = await createHousehold(defaultName, freshPayload);
      const record = await loadHouseholdData(newId);
      prefetchedRecordRef.current = { householdId: newId, record };
      workspaceEpochRef.current += 1;
      clearPendingSyncState();
      await switchWorkspaceLocal(
        { kind: "household", householdId: newId, name: defaultName },
        record.payload,
      );
      await refreshHouseholds();
    },
    [refreshHouseholds, clearPendingSyncState, switchWorkspaceLocal],
  );

  const handleRevokedHousehold = useCallback(
    async (householdId: string, householdName: string) => {
      workspaceEpochRef.current += 1;
      clearPendingSyncState();
      await removeHouseholdLocalCache(householdId);
      try {
        await activateFallbackBudgetAfterRemoval(householdId);
      } catch {
        await switchWorkspaceLocal({ kind: "personal" });
        void refreshHouseholds();
      }
      revokedCbRef.current?.(householdName);
    },
    [
      clearPendingSyncState,
      removeHouseholdLocalCache,
      activateFallbackBudgetAfterRemoval,
      switchWorkspaceLocal,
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
    if (targetWs.kind !== "household") return;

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
        const saved = await saveHouseholdData(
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

        if (isAccessRevokedError(error)) {
          queuedPayloadRef.current = null;
          await handleRevokedHousehold(targetWs.householdId, targetWs.name);
          return;
        }

        const message = error instanceof Error ? error.message : String(error);
        if (message.includes("Revision conflict")) {
          try {
            const latest = await loadHouseholdData(targetWs.householdId);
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

  // Load active cloud budget once unified budgets are ready for this signed-in user.
  useEffect(() => {
    if (!ready || !authReady || !session) {
      setCloudEnabled(false);
      setCloudSyncStatus("off");
      clearPendingSyncState();
      return;
    }

    if (unifiedReadyUserId !== session.user.id) {
      return;
    }

    if (workspace.kind !== "household") {
      return;
    }

    let active = true;
    const expectedKey = activeWorkspaceKey;
    const expectedEpoch = (workspaceEpochRef.current += 1);
    const targetHouseholdId = workspace.householdId;
    const targetHouseholdName = workspace.name;
    clearPendingSyncState();
    setCloudEnabled(false);
    setCloudSyncStatus("loading");

    const loadInitial = async (): Promise<CloudDataRecord> => {
      const prefetched = prefetchedRecordRef.current;
      if (prefetched && prefetched.householdId === targetHouseholdId) {
        prefetchedRecordRef.current = null;
        return prefetched.record;
      }
      return loadHouseholdData(targetHouseholdId);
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
        if (isAccessRevokedError(error)) {
          void handleRevokedHousehold(targetHouseholdId, targetHouseholdName);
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
    unifiedReadyUserId,
    activeWorkspaceKey,
    workspace.kind,
    applyRemoteRecord,
    clearPendingSyncState,
    handleRevokedHousehold,
  ]);

  // Attach Realtime subscription whenever cloud sync is enabled (including after offline recovery).
  useEffect(() => {
    if (!ready || !authReady || !session || !cloudEnabled) return;
    const targetWs = workspaceRef.current;
    if (targetWs.kind !== "household") return;

    let active = true;
    const expectedKey = activeWorkspaceKey;
    const expectedEpoch = workspaceEpochRef.current;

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

    const channel = subscribeToHousehold(targetWs.householdId, handleRealtime);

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
    if (workspaceRef.current.kind !== "household") return;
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
      if (targetWs.kind !== "household") return;
      const targetKey = workspaceKeyRef.current;
      const targetEpoch = workspaceEpochRef.current;
      loadHouseholdData(targetWs.householdId)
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
          if (isAccessRevokedError(error)) {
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
      workspaceRef.current.kind === "household" &&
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
    async (
      name: string,
      seedMode: "current" | "empty",
      budgetType: BudgetType = "personal",
    ): Promise<string> => {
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
            ? {
                ...stripLegacyMigrationFields(current),
                budgetType,
                onboardingComplete: true,
              }
            : {
                ...seed,
                budgetType,
                onboardingComplete: budgetType === "business" ? false : true,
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
        await removeHouseholdLocalCache(householdId);
        if (isCurrent) {
          await activateFallbackBudgetAfterRemoval(householdId);
        } else {
          await refreshHouseholds();
        }
      } finally {
        setSwitchingWorkspace(false);
      }
    },
    [
      removeHouseholdLocalCache,
      activateFallbackBudgetAfterRemoval,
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
        await removeHouseholdLocalCache(householdId);
        if (isCurrent) {
          await activateFallbackBudgetAfterRemoval(householdId);
        } else {
          await refreshHouseholds();
        }
      } finally {
        setSwitchingWorkspace(false);
      }
    },
    [
      removeHouseholdLocalCache,
      activateFallbackBudgetAfterRemoval,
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
    if (targetWs.kind !== "household") return null;
    const targetKey = workspaceKeyRef.current;
    const targetEpoch = workspaceEpochRef.current;
    setCloudSyncStatus("loading");
    try {
      await flushPendingBeforeSwitch();
      const latest = await loadHouseholdData(targetWs.householdId);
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
    if (!session) throw new Error(trSync("Du må være innlogget.", "You must be signed in."));
    if (unifiedReadyUserId !== session.user.id) {
      await ensureUnifiedBudgets();
      return;
    }
    const targetWs = workspaceRef.current;
    if (targetWs.kind !== "household") {
      await ensureUnifiedBudgets();
      return;
    }
    const targetKey = workspaceKeyRef.current;
    const targetEpoch = workspaceEpochRef.current;
    setCloudSyncStatus("loading");
    try {
      const record = await loadHouseholdData(targetWs.householdId);
      applyRemoteRecord(record, targetKey, targetEpoch);
    } catch (error: unknown) {
      if (
        workspaceKeyRef.current === targetKey &&
        workspaceEpochRef.current === targetEpoch &&
        isAccessRevokedError(error)
      ) {
        await handleRevokedHousehold(targetWs.householdId, targetWs.name);
        return;
      }
      throw error;
    }
  }, [
    session,
    unifiedReadyUserId,
    ensureUnifiedBudgets,
    applyRemoteRecord,
    handleRevokedHousehold,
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

  const loadBudgetPayload = useCallback(
    async (budgetId: string): Promise<AppData> => {
      if (session) {
        if (
          workspaceRef.current.kind === "household" &&
          workspaceRef.current.householdId === budgetId
        ) {
          return latestDataRef.current;
        }
        const record = await loadHouseholdData(budgetId);
        await writeWorkspaceCacheLocal(
          { kind: "household", householdId: budgetId, name: "" },
          record.payload,
        );
        return record.payload;
      }

      const isActiveLocal =
        (budgetId === LOCAL_DEFAULT_BUDGET_ID &&
          workspaceRef.current.kind === "personal") ||
        (workspaceRef.current.kind === "local" &&
          workspaceRef.current.localId === budgetId);
      if (isActiveLocal) {
        return latestDataRef.current;
      }
      const targetWs: ActiveWorkspace =
        budgetId === LOCAL_DEFAULT_BUDGET_ID
          ? { kind: "personal" }
          : { kind: "local", localId: budgetId, name: "" };
      return readWorkspaceCacheLocal(targetWs);
    },
    [session, writeWorkspaceCacheLocal, readWorkspaceCacheLocal],
  );

  const mutateOtherWorkspace = useCallback(
    async (
      target: ActiveWorkspace,
      mutator: (prev: AppData) => AppData,
    ): Promise<AppData> => {
      if (session && target.kind === "household") {
        let record = await loadHouseholdData(target.householdId);
        let nextPayload = migrateAppData(mutator(migrateAppData(record.payload)));
        try {
          const saved = await saveHouseholdData(
            target.householdId,
            nextPayload,
            record.revision,
          );
          await writeWorkspaceCacheLocal(target, saved.payload);
          return saved.payload;
        } catch (error: unknown) {
          // Retry once against latest revision on optimistic-lock conflict.
          const msg =
            error && typeof error === "object" && "message" in error
              ? String((error as { message?: unknown }).message || "")
              : "";
          if (msg.toLowerCase().includes("conflict")) {
            record = await loadHouseholdData(target.householdId);
            nextPayload = migrateAppData(
              mutator(migrateAppData(record.payload)),
            );
            const saved = await saveHouseholdData(
              target.householdId,
              nextPayload,
              record.revision,
            );
            await writeWorkspaceCacheLocal(target, saved.payload);
            return saved.payload;
          }
          throw error;
        }
      }

      const localPrev = await readWorkspaceCacheLocal(target);
      const localNext = migrateAppData(mutator(localPrev));
      await writeWorkspaceCacheLocal(target, localNext);
      return localNext;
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
    setUnifiedReadyUserId(null);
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
    loadBudgetPayload,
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
