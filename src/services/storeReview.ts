import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import type { AppData } from "../domain/types";
import { countAppDataItems } from "../domain/migrations";

const REVIEW_META_KEY = "@oversiktsapp/review-meta/v1";
const MIN_ITEMS_FOR_REVIEW = 5;
const MIN_ACTIVE_DAYS_FOR_REVIEW = 2;

type ReviewMeta = {
  activeDays: string[];
  lastPromptedVersion: string | null;
};

type StoreReviewModule = {
  isAvailableAsync: () => Promise<boolean>;
  requestReview: () => Promise<void>;
};

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function getAppVersion(): string {
  return String(Constants.expoConfig?.version || "1.0.0");
}

function loadStoreReviewModule(): StoreReviewModule | null {
  try {
    // Dynamic require keeps OTA updates safe on older native binaries where expo-store-review is not yet linked.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("expo-store-review") as Partial<StoreReviewModule>;
    if (
      typeof mod?.isAvailableAsync === "function" &&
      typeof mod?.requestReview === "function"
    ) {
      return mod as StoreReviewModule;
    }
    return null;
  } catch {
    return null;
  }
}

async function readReviewMeta(): Promise<ReviewMeta> {
  try {
    const raw = await AsyncStorage.getItem(REVIEW_META_KEY);
    if (!raw) return { activeDays: [], lastPromptedVersion: null };
    const parsed = JSON.parse(raw) as Partial<ReviewMeta>;
    return {
      activeDays: Array.isArray(parsed.activeDays)
        ? parsed.activeDays.filter((d): d is string => typeof d === "string")
        : [],
      lastPromptedVersion:
        typeof parsed.lastPromptedVersion === "string"
          ? parsed.lastPromptedVersion
          : null,
    };
  } catch {
    return { activeDays: [], lastPromptedVersion: null };
  }
}

async function writeReviewMeta(meta: ReviewMeta): Promise<void> {
  try {
    await AsyncStorage.setItem(REVIEW_META_KEY, JSON.stringify(meta));
  } catch {
    // Best effort only.
  }
}

export async function recordActiveAppDay(): Promise<void> {
  if (Platform.OS === "web") return;
  const today = todayIsoDate();
  const meta = await readReviewMeta();
  if (meta.activeDays.includes(today)) return;
  const nextDays = [...meta.activeDays, today].slice(-10);
  await writeReviewMeta({ ...meta, activeDays: nextDays });
}

export async function maybeRequestStoreReview(data: AppData): Promise<void> {
  if (Platform.OS === "web") return;
  if (!data.onboardingComplete) return;
  if (countAppDataItems(data) < MIN_ITEMS_FOR_REVIEW) return;

  const storeReview = loadStoreReviewModule();
  if (!storeReview) return;

  const currentVersion = getAppVersion();
  const today = todayIsoDate();
  const meta = await readReviewMeta();
  const activeDays = meta.activeDays.includes(today)
    ? meta.activeDays
    : [...meta.activeDays, today].slice(-10);

  if (activeDays.length !== meta.activeDays.length) {
    await writeReviewMeta({ ...meta, activeDays });
  }

  if (activeDays.length < MIN_ACTIVE_DAYS_FOR_REVIEW) return;
  if (meta.lastPromptedVersion === currentVersion) return;

  try {
    const available = await storeReview.isAvailableAsync();
    if (!available) return;
    await writeReviewMeta({
      activeDays,
      lastPromptedVersion: currentVersion,
    });
    await storeReview.requestReview();
  } catch {
    // Ignore store review errors silently — never interrupt user flow.
  }
}
