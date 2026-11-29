import type { AppLocale, CurrencyCode, Period } from "./types";

export type CurrencyMeta = {
  code: CurrencyCode;
  symbol: string;
  position: "prefix" | "suffix";
  labelNb: string;
  labelEn: string;
};

export const CURRENCY_OPTIONS: CurrencyMeta[] = [
  { code: "NOK", symbol: "kr", position: "suffix", labelNb: "Norske kroner (NOK)", labelEn: "Norwegian krone (NOK)" },
  { code: "SEK", symbol: "kr", position: "suffix", labelNb: "Svenske kroner (SEK)", labelEn: "Swedish krona (SEK)" },
  { code: "DKK", symbol: "kr", position: "suffix", labelNb: "Danske kroner (DKK)", labelEn: "Danish krone (DKK)" },
  { code: "EUR", symbol: "€", position: "prefix", labelNb: "Euro (EUR)", labelEn: "Euro (EUR)" },
  { code: "USD", symbol: "$", position: "prefix", labelNb: "Amerikanske dollar (USD)", labelEn: "US dollar (USD)" },
  { code: "GBP", symbol: "£", position: "prefix", labelNb: "Britiske pund (GBP)", labelEn: "British pound (GBP)" },
];

export const VALID_CURRENCIES = new Set<CurrencyCode>(
  CURRENCY_OPTIONS.map((c) => c.code),
);

let activeCurrency: CurrencyCode = "NOK";
let activeLocale: AppLocale = "nb";

export function setFormattingPreferences(
  currency: CurrencyCode = "NOK",
  locale: AppLocale = "nb",
): void {
  activeCurrency = VALID_CURRENCIES.has(currency) ? currency : "NOK";
  activeLocale = locale === "en" ? "en" : "nb";
}

export function getFormattingPreferences(): {
  currency: CurrencyCode;
  locale: AppLocale;
} {
  return { currency: activeCurrency, locale: activeLocale };
}

export function getCurrencyMeta(
  currency: CurrencyCode = activeCurrency,
): CurrencyMeta {
  return (
    CURRENCY_OPTIONS.find((c) => c.code === currency) || CURRENCY_OPTIONS[0]
  );
}

const intlLocale = (locale: AppLocale = activeLocale): string =>
  locale === "en" ? "en-US" : "nb-NO";

export const fmt = (n: number, locale: AppLocale = activeLocale): string =>
  new Intl.NumberFormat(intlLocale(locale), {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(n);

export const formatMoney = (
  n: number,
  currency: CurrencyCode = activeCurrency,
  locale: AppLocale = activeLocale,
): string => {
  const meta = getCurrencyMeta(currency);
  const negative = n < 0;
  const formatted = fmt(Math.abs(n), locale);
  if (meta.position === "prefix" && locale === "en") {
    return `${negative ? "-" : ""}${meta.symbol}${formatted}`;
  }
  if (meta.position === "prefix") {
    return `${negative ? "-" : ""}${formatted} ${meta.symbol}`;
  }
  return `${negative ? "-" : ""}${formatted} ${meta.symbol}`;
};

export const kr = (n: number): string => formatMoney(n);

export const fmtPct = (
  n: number,
  locale: AppLocale = activeLocale,
): string => (locale === "en" ? `${n}%` : `${n} %`);

const normalizeNumericInput = (x = ""): string => {
  const trimmed = x.replace(/\s/g, "");
  const lastDot = trimmed.lastIndexOf(".");
  const lastComma = trimmed.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    // Mixed separators (e.g. "1,200.50" or "1.200,50"): the rightmost one is the decimal separator.
    if (lastDot > lastComma) {
      return trimmed.replace(/,/g, "");
    }
    return trimmed.replace(/\./g, "").replace(",", ".");
  }
  return trimmed.replace(",", ".");
};

export const num = (x = ""): number => {
  const n = Number(normalizeNumericInput(x).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

export const groupDigits = (x = ""): string => {
  const raw = normalizeNumericInput(x)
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

export const periodLabel = (
  period: Period,
  locale: AppLocale = activeLocale,
): string => {
  if (locale === "en") {
    return period === "once"
      ? "One-time"
      : period === "year"
        ? "Per year"
        : period === "quarter"
          ? "Per quarter"
          : "Per month";
  }
  return period === "once"
    ? "Enkeltpost"
    : period === "year"
      ? "Per år"
      : period === "quarter"
        ? "Per kvartal"
        : "Per måned";
};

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

const ENGLISH_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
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

export const ENGLISH_MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export const getMonthsShort = (locale: AppLocale = activeLocale): string[] =>
  locale === "en" ? ENGLISH_MONTHS_SHORT : NORWEGIAN_MONTHS_SHORT;

export const formatMonthLabel = (
  monthKey: string,
  locale: AppLocale = activeLocale,
): string => {
  const [yRaw, mRaw] = monthKey.split("-");
  const monthIdx = (Number(mRaw) || 1) - 1;
  const list = locale === "en" ? ENGLISH_MONTHS : NORWEGIAN_MONTHS;
  const fallback = locale === "en" ? "Month" : "Måned";
  const name = list[monthIdx] || fallback;
  return `${name} ${yRaw}`;
};

export const formatShortMonth = (
  monthKey: string,
  locale: AppLocale = activeLocale,
): string => {
  const [yRaw, mRaw] = monthKey.split("-");
  const monthIdx = (Number(mRaw) || 1) - 1;
  const list = locale === "en" ? ENGLISH_MONTHS_SHORT : NORWEGIAN_MONTHS_SHORT;
  const name = list[monthIdx] || "";
  return `${name} ${yRaw}`;
};

export const countText = (
  count: number,
  singular: string,
  plural: string,
): string => `${count} ${count === 1 ? singular : plural}`;

export const durationText = (
  months: number,
  locale: AppLocale = activeLocale,
): string => {
  if (locale === "en") {
    if (months < 12) return `${months} ${months === 1 ? "month" : "months"}`;
    const years = Math.floor(months / 12);
    const rest = months % 12;
    const yearText = `${years} ${years === 1 ? "year" : "years"}`;
    return rest
      ? `${yearText} and ${rest} ${rest === 1 ? "month" : "months"}`
      : yearText;
  }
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
    .replace(/ø/g, "o")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
