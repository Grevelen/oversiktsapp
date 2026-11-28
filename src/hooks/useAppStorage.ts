import { useCallback, useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { AppData } from "../domain/types";
import {
  STORAGE_KEY,
  migrateAppData,
  parseStoredAppData,
  seed,
} from "../domain/migrations";

export function useAppStorage() {
  const [data, setData] = useState<AppData>(seed);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw && active) {
          const restored = parseStoredAppData(raw);
          if (restored) setData(restored);
        }
      } catch {
        // Ignore corrupt/unreadable storage and fall back to seed.
      } finally {
        if (active) setReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(migrateAppData(data)),
    ).catch(() => {});
  }, [data, ready]);

  const clearLocalStorage = useCallback(async () => {
    await AsyncStorage.removeItem(STORAGE_KEY);
    setData(seed);
  }, []);

  return { data, setData, ready, clearLocalStorage };
}
