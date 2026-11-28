import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import type { AppData, CloudSyncStatus } from "../domain/types";
import { countAppDataItems, migrateAppData } from "../domain/migrations";
import {
  bootstrapPersonalCloud,
  loadPersonalCloud,
  removeRealtimeChannel,
  savePersonalCloud,
  subscribeToPersonalCloud,
  type CloudDataRecord,
} from "../services/householdService";

const SAVE_DEBOUNCE_MS = 350;

const serializePayload = (payload: AppData): string =>
  JSON.stringify(migrateAppData(payload));

type UseCloudSyncParams = {
  ready: boolean;
  session: Session | null;
  data: AppData;
  setData: (next: AppData) => void;
  onConflictOverwrite?: (overwrittenLocal: AppData) => void;
};

export function useCloudSync({
  ready,
  session,
  data,
  setData,
  onConflictOverwrite,
}: UseCloudSyncParams) {
  const [personalCloudEnabled, setPersonalCloudEnabled] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] =
    useState<CloudSyncStatus>("off");
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const revisionRef = useRef<number | null>(null);
  const lastSyncedJsonRef = useRef<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const queuedPayloadRef = useRef<AppData | null>(null);
  const latestDataRef = useRef<AppData>(data);
  const conflictCbRef = useRef(onConflictOverwrite);

  latestDataRef.current = data;
  conflictCbRef.current = onConflictOverwrite;

  const applyRemoteRecord = useCallback(
    (record: CloudDataRecord) => {
      const migrated = migrateAppData(record.payload);
      revisionRef.current = record.revision;
      lastSyncedJsonRef.current = serializePayload(migrated);
      setData(migrated);
      setPersonalCloudEnabled(true);
      setCloudSyncStatus("synced");
      setLastCloudSyncAt(new Date());
    },
    [setData],
  );

  const flushSaveQueue = useCallback(async () => {
    if (inFlightRef.current) return;
    if (revisionRef.current === null) return;

    const nextPayload = queuedPayloadRef.current;
    if (!nextPayload) return;

    const nextJson = serializePayload(nextPayload);
    if (nextJson === lastSyncedJsonRef.current) {
      queuedPayloadRef.current = null;
      setCloudSyncStatus("synced");
      return;
    }

    queuedPayloadRef.current = null;
    inFlightRef.current = true;
    setCloudSyncStatus("uploading");

    try {
      const saved = await savePersonalCloud(nextPayload, revisionRef.current);
      revisionRef.current = saved.revision;
      lastSyncedJsonRef.current = serializePayload(saved.payload);
      setLastCloudSyncAt(new Date());

      if (!queuedPayloadRef.current) {
        setCloudSyncStatus("synced");
      }
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("Revision conflict")) {
        try {
          const latest = await loadPersonalCloud();
          const overwritten = latestDataRef.current;
          applyRemoteRecord(latest);
          queuedPayloadRef.current = null;
          conflictCbRef.current?.(overwritten);
        } catch {
          setCloudSyncStatus("error");
        }
      } else {
        setCloudSyncStatus("error");
      }
    } finally {
      inFlightRef.current = false;
      if (queuedPayloadRef.current) {
        void flushSaveQueue();
      }
    }
  }, [applyRemoteRecord]);

  // Bootstrap and subscribe whenever the authenticated user changes.
  useEffect(() => {
    if (!ready || !session) {
      setPersonalCloudEnabled(false);
      setCloudSyncStatus("off");
      revisionRef.current = null;
      lastSyncedJsonRef.current = null;
      queuedPayloadRef.current = null;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      return;
    }

    let active = true;
    let channel: ReturnType<typeof subscribeToPersonalCloud> | null = null;
    setCloudSyncStatus("loading");

    bootstrapPersonalCloud(latestDataRef.current)
      .then((record) => {
        if (!active) return;
        applyRemoteRecord(record);
        channel = subscribeToPersonalCloud(session.user.id, (next) => {
          if (!active) return;
          if (next.revision <= (revisionRef.current ?? -1)) return;
          applyRemoteRecord(next);
        });
      })
      .catch(() => {
        if (!active) return;
        setPersonalCloudEnabled(false);
        setCloudSyncStatus("error");
      });

    return () => {
      active = false;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (channel) {
        void removeRealtimeChannel(channel);
      }
    };
  }, [ready, session?.user.id, applyRemoteRecord]);

  // Debounced, serialized upload whenever local data diverges from last synced snapshot.
  useEffect(() => {
    if (!ready || !session || !personalCloudEnabled) return;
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
  }, [data, ready, session?.user.id, personalCloudEnabled, flushSaveQueue]);

  const refreshPersonalCloud = useCallback(async () => {
    if (!session || !personalCloudEnabled) return null;
    setCloudSyncStatus("loading");
    const latest = await loadPersonalCloud();
    applyRemoteRecord(latest);
    return {
      itemCount: countAppDataItems(latest.payload),
      revision: latest.revision,
    };
  }, [session, personalCloudEnabled, applyRemoteRecord]);

  const activatePersonalCloud = useCallback(async () => {
    if (!session) throw new Error("Du må være innlogget.");
    setCloudSyncStatus("loading");
    const record = await bootstrapPersonalCloud(latestDataRef.current);
    applyRemoteRecord(record);
  }, [session, applyRemoteRecord]);

  const pullToRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      if (session) {
        if (personalCloudEnabled) {
          await refreshPersonalCloud();
        } else {
          await activatePersonalCloud();
        }
      }
    } catch {
      setCloudSyncStatus("error");
    } finally {
      setRefreshing(false);
    }
  }, [
    refreshing,
    session,
    personalCloudEnabled,
    refreshPersonalCloud,
    activatePersonalCloud,
  ]);

  const disconnectCloudState = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    queuedPayloadRef.current = null;
    revisionRef.current = null;
    lastSyncedJsonRef.current = null;
    setPersonalCloudEnabled(false);
    setCloudSyncStatus("off");
    setLastCloudSyncAt(null);
  }, []);

  return {
    personalCloudEnabled,
    cloudSyncStatus,
    lastCloudSyncAt,
    refreshing,
    refreshPersonalCloud,
    activatePersonalCloud,
    pullToRefresh,
    disconnectCloudState,
  };
}
