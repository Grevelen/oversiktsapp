import type { AppData, AppLocale, PersonFilter } from "./types";
import { parseDate } from "./formatters";
import { formatSplitsSummary } from "./peopleEngine";
import { getBudgetShareForPerson } from "./statisticsEngine";

export type UpcomingRenewal = {
  id: string;
  sourceId: string;
  kind: "insurance" | "subscription";
  name: string;
  provider?: string;
  dateText: string;
  date: Date;
  daysUntil: number;
  monthly: number;
  annual: number;
  ownerLabel: string;
};

function startOfLocalDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

const MS_PER_DAY = 86_400_000;

/**
 * Collects insurance and subscription agreements with valid renewal/expiry dates
 * within [-30, +365] days from `now`, sorted chronologically (soonest first).
 */
export function getUpcomingRenewals(
  data: AppData,
  now: Date = new Date(),
  personFilter: PersonFilter = "all",
  locale: AppLocale = data.locale === "en" ? "en" : "nb",
): UpcomingRenewal[] {
  const todayMs = startOfLocalDay(now);
  const validPersonIds = new Set(data.people.map((p) => p.id));
  const sharedLabel = locale === "en" ? "Shared" : "Felles";
  const result: UpcomingRenewal[] = [];

  for (const ins of data.insurance) {
    const share = getBudgetShareForPerson(
      ins.splits,
      personFilter,
      validPersonIds,
    );
    if (share <= 0) continue;
    const rawDate = (ins.expiryDate || ins.renewal || "").trim();
    if (!rawDate) continue;
    const parsed = parseDate(rawDate);
    if (!parsed) continue;
    const daysUntil = Math.round(
      (startOfLocalDay(parsed) - todayMs) / MS_PER_DAY,
    );
    if (daysUntil < -30 || daysUntil > 365) continue;
    const monthly = ins.monthly * (share / 100);
    result.push({
      id: `ren-ins-${ins.id}`,
      sourceId: ins.id,
      kind: "insurance",
      name: ins.type,
      provider:
        ins.provider && ins.provider !== "Ikke registrert"
          ? ins.provider
          : undefined,
      dateText: rawDate,
      date: parsed,
      daysUntil,
      monthly,
      annual: monthly * 12,
      ownerLabel: formatSplitsSummary(ins.splits, data.people) || sharedLabel,
    });
  }

  for (const sub of data.subscriptions) {
    const share = getBudgetShareForPerson(
      sub.splits,
      personFilter,
      validPersonIds,
    );
    if (share <= 0) continue;
    const rawDate = (sub.renewal || "").trim();
    if (!rawDate) continue;
    const parsed = parseDate(rawDate);
    if (!parsed) continue;
    const daysUntil = Math.round(
      (startOfLocalDay(parsed) - todayMs) / MS_PER_DAY,
    );
    if (daysUntil < -30 || daysUntil > 365) continue;
    const monthly = sub.monthly * (share / 100);
    result.push({
      id: `ren-sub-${sub.id}`,
      sourceId: sub.id,
      kind: "subscription",
      name: sub.name,
      dateText: rawDate,
      date: parsed,
      daysUntil,
      monthly,
      annual: monthly * 12,
      ownerLabel: formatSplitsSummary(sub.splits, data.people) || sharedLabel,
    });
  }

  return result.sort(
    (a, b) => a.daysUntil - b.daysUntil || b.monthly - a.monthly,
  );
}

export function formatRenewalCountdown(
  daysUntil: number,
  locale: AppLocale,
): string {
  const isEn = locale === "en";
  if (daysUntil < 0) {
    const overdue = Math.abs(daysUntil);
    return isEn
      ? overdue === 1
        ? "1 day ago"
        : `${overdue} days ago`
      : overdue === 1
        ? "1 dag siden"
        : `${overdue} dager siden`;
  }
  if (daysUntil === 0) return isEn ? "Today" : "I dag";
  if (daysUntil === 1) return isEn ? "Tomorrow" : "I morgen";
  if (daysUntil < 30) {
    return isEn ? `In ${daysUntil} days` : `Om ${daysUntil} dager`;
  }
  const months = Math.round(daysUntil / 30);
  return isEn
    ? months === 1
      ? "In ~1 month"
      : `In ~${months} months`
    : months === 1
      ? "Om ca. 1 mnd"
      : `Om ca. ${months} mnd`;
}
