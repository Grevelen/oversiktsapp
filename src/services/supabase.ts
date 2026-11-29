import "react-native-url-polyfill/auto";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { createClient } from "@supabase/supabase-js";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(
    "Supabase-miljøvariabler mangler. Sett EXPO_PUBLIC_SUPABASE_URL og EXPO_PUBLIC_SUPABASE_ANON_KEY.",
  );
}

// SecureStore has a ~2048-byte limit per key on mobile; Supabase session JSON
// frequently exceeds this. Splitting by UTF-8 byte length keeps multi-byte
// characters safely under the limit, while WHEN_UNLOCKED_THIS_DEVICE_ONLY
// prevents auth tokens from migrating into iCloud/device backups.
const CHUNK_BYTE_LIMIT = 1600;
const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
const chunkCountKey = (key: string) => `${key}__chunks`;
const chunkKey = (key: string, index: number) => `${key}__chunk_${index}`;

function utf8ByteLength(ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  if (code <= 0x7f) return 1;
  if (code <= 0x7ff) return 2;
  if (code <= 0xffff) return 3;
  return 4;
}

function splitByUtf8Bytes(value: string, maxBytes: number): string[] {
  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;

  for (const ch of value) {
    const chBytes = utf8ByteLength(ch);
    if (currentBytes + chBytes > maxBytes && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0 || chunks.length === 0) {
    chunks.push(current);
  }
  return chunks;
}

const storage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === "web") {
      return AsyncStorage.getItem(key);
    }
    const countRaw = await SecureStore.getItemAsync(chunkCountKey(key));
    if (countRaw) {
      const count = Number.parseInt(countRaw, 10);
      if (Number.isFinite(count) && count > 0) {
        const parts: string[] = [];
        for (let i = 0; i < count; i += 1) {
          const part = await SecureStore.getItemAsync(chunkKey(key, i));
          if (part === null) return null;
          parts.push(part);
        }
        return parts.join("");
      }
    }
    return SecureStore.getItemAsync(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === "web") {
      await AsyncStorage.setItem(key, value);
      return;
    }
    const prevCountRaw = await SecureStore.getItemAsync(chunkCountKey(key));
    const prevCount = prevCountRaw ? Number.parseInt(prevCountRaw, 10) : 0;
    const chunks = splitByUtf8Bytes(value, CHUNK_BYTE_LIMIT);

    if (chunks.length === 1) {
      await SecureStore.setItemAsync(key, chunks[0], SECURE_STORE_OPTIONS);
      await SecureStore.deleteItemAsync(chunkCountKey(key)).catch(() => {});
      if (Number.isFinite(prevCount) && prevCount > 0) {
        for (let i = 0; i < prevCount; i += 1) {
          await SecureStore.deleteItemAsync(chunkKey(key, i)).catch(() => {});
        }
      }
      return;
    }

    // Write new chunks before updating count so an interrupted write avoids leaving an empty session.
    for (let i = 0; i < chunks.length; i += 1) {
      await SecureStore.setItemAsync(
        chunkKey(key, i),
        chunks[i],
        SECURE_STORE_OPTIONS,
      );
    }
    await SecureStore.setItemAsync(
      chunkCountKey(key),
      String(chunks.length),
      SECURE_STORE_OPTIONS,
    );
    await SecureStore.deleteItemAsync(key).catch(() => {});
    if (Number.isFinite(prevCount) && prevCount > chunks.length) {
      for (let i = chunks.length; i < prevCount; i += 1) {
        await SecureStore.deleteItemAsync(chunkKey(key, i)).catch(() => {});
      }
    }
  },

  async removeItem(key: string): Promise<void> {
    if (Platform.OS === "web") {
      await AsyncStorage.removeItem(key);
      return;
    }
    const countRaw = await SecureStore.getItemAsync(chunkCountKey(key));
    if (countRaw) {
      const count = Number.parseInt(countRaw, 10);
      if (Number.isFinite(count) && count > 0) {
        for (let i = 0; i < count; i += 1) {
          await SecureStore.deleteItemAsync(chunkKey(key, i)).catch(() => {});
        }
      }
      await SecureStore.deleteItemAsync(chunkCountKey(key)).catch(() => {});
    }
    await SecureStore.deleteItemAsync(key).catch(() => {});
  },
};

export const supabase = createClient(url, anonKey, {
  auth: {
    storage,
    flowType: "pkce",
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
