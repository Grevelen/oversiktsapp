import type { Period } from "./types";

export const fmt = (n: number): string =>
  new Intl.NumberFormat("nb-NO", {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n);

export const kr = (n: number): string => `${fmt(n)} kr`;

export const num = (x = ""): number => {
  const n = Number(
    x
      .replace(/\s/g, "")
      .replace(",", ".")
      .replace(/[^0-9.]/g, ""),
  );
  return Number.isFinite(n) ? n : 0;
};

export const groupDigits = (x = ""): string => {
  const raw = x
    .replace(/\s/g, "")
    .replace(".", ",")
    .replace(/[^0-9,]/g, "");
  const [whole = "", ...rest] = raw.split(",");
  const decimals = rest.join("").slice(0, 2);
  const grouped = whole
    ? new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 0 }).format(
        Number(whole),
      )
    : "";
  return decimals.length || raw.includes(",")
    ? `${grouped || "0"},${decimals}`
    : grouped;
};

export const uid = (prefix: string): string =>
  `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;

export const dateText = (d: Date): string =>
  new Intl.DateTimeFormat("nb-NO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(d);

export const parseDate = (x = ""): Date | null => {
  const m = x.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/);
  if (!m) return null;
  const year = Number(m[3]);
  const month = Number(m[2]) - 1;
  const day = Number(m[1]);
  const candidate = new Date(year, month, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month ||
    candidate.getDate() !== day
  ) {
    return null;
  }
  return candidate;
};

export const periodToMonthly = (amount: number, period: Period): number => {
  if (period === "quarter") return amount / 3;
  if (period === "year") return amount / 12;
  return amount;
};

export const periodLabel = (period: Period): string =>
  period === "once"
    ? "Enkeltpost"
    : period === "year"
      ? "Per år"
      : period === "quarter"
        ? "Per kvartal"
        : "Per måned";

export const toMonthKey = (d: Date = new Date()): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
};

export const monthKeyFromDateText = (dateStr = ""): string | null => {
  const parsed = parseDate(dateStr);
  return parsed ? toMonthKey(parsed) : null;
};

export const shiftMonthKey = (monthKey: string, delta: number): string => {
  const [yRaw, mRaw] = monthKey.split("-");
  const year = Number(yRaw) || new Date().getFullYear();
  const month = (Number(mRaw) || 1) - 1;
  return toMonthKey(new Date(year, month + delta, 1));
};

const NORWEGIAN_MONTHS = [
  "Januar",
  "Februar",
  "Mars",
  "April",
  "Mai",
  "Juni",
  "Juli",
  "August",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export const NORWEGIAN_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mai",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export const formatMonthLabel = (monthKey: string): string => {
  const [yRaw, mRaw] = monthKey.split("-");
  const monthIdx = (Number(mRaw) || 1) - 1;
  const name = NORWEGIAN_MONTHS[monthIdx] || "Måned";
  return `${name} ${yRaw}`;
};

export const formatShortMonth = (monthKey: string): string => {
  const [yRaw, mRaw] = monthKey.split("-");
  const monthIdx = (Number(mRaw) || 1) - 1;
  const name = NORWEGIAN_MONTHS_SHORT[monthIdx] || "";
  return `${name} ${yRaw}`;
};

export const countText = (
  count: number,
  singular: string,
  plural: string,
): string => `${count} ${count === 1 ? singular : plural}`;

export const durationText = (months: number): string => {
  if (months < 12) return `${months} ${months === 1 ? "måned" : "måneder"}`;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const yearText = `${years} år`;
  return rest
    ? `${yearText} og ${rest} ${rest === 1 ? "måned" : "måneder"}`
    : yearText;
};

export const normalizeSearchText = (value = ""): string =>
  value
    .toLocaleLowerCase("nb-NO")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
