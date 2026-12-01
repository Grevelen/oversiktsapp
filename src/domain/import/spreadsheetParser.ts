import * as XLSX from "xlsx";
import type { AppData, GoalCategory, Period } from "../types";
import {
  EXPENSE_TYPES,
  GOAL_CATEGORIES,
  INCOME_TYPES,
  INSURANCE_PROVIDERS,
  INSURANCE_TYPES,
  SUBSCRIPTION_TYPES,
} from "../catalogs";
import { matchCategoryInput } from "../categoryMatcher";
import {
  dateText,
  normalizeSearchText,
  periodToMonthly,
  toMonthKey,
  uid,
} from "../formatters";
import type {
  ImportConfidence,
  ImportDraftItem,
  ImportParseResult,
  ImportParseWarning,
  ImportSheetInfo,
  ImportSkippedRow,
  ImportSourceKind,
  ImportTargetKind,
} from "./importTypes";

const MAX_IMPORT_ITEMS = 250;

type RawCell = string | number | boolean | Date | null | undefined;
type RawRow = RawCell[];

type ColumnMap = {
  headerRowIndex: number;
  nameCol: number;
  typeCol: number;
  categoryCol: number;
  amountCol: number;
  inCol: number;
  outCol: number;
  periodCol: number;
  dateCol: number;
  noteCol: number;
  monthCols: number[];
  averageCol: number;
};

type SectionState = {
  kind: ImportTargetKind | null;
  expenseGroupHint: string | null;
};

const SUMMARY_PREFIX_RE =
  /^(sum|totalt|total|delsum|subtotal|deltotal|rest|til overs|balanse|netto|overskudd|underskudd|differanse|disponibelt|margin|gjennomsnitt|snitt|remaining|left\s*over|balance|net\s+total|grand\s+total|summary|resultat)\b/i;

const SUMMARY_EXACT_RE =
  /\b(sum\s+(inntekt|inntekter|utgift|utgifter|faste|variable|forsikring|abonnement|sparing|totalt)|totalt\s+(inntekt|utgift|per\s+mnd|pr\.?\s*mnd|mnd|ar)|inntekter\s*-\s*utgifter|income\s*-\s*expenses|net\s+cash\s*flow)\b/i;

const TRANSFER_RE =
  /\b(overforing\s+(mellom\s+egne|til\s+egen|fra\s+egen)|egen\s+konto|mellom\s+egne\s+kontoer|internal\s+transfer|own\s+account\s+transfer)\b/i;

const MONTH_HEADER_TOKENS = new Set([
  "jan",
  "januar",
  "january",
  "feb",
  "februar",
  "february",
  "mar",
  "mars",
  "march",
  "apr",
  "april",
  "mai",
  "may",
  "jun",
  "juni",
  "june",
  "jul",
  "juli",
  "july",
  "aug",
  "august",
  "sep",
  "sept",
  "september",
  "okt",
  "oct",
  "oktober",
  "october",
  "nov",
  "november",
  "des",
  "dec",
  "desember",
  "december",
]);

function cellToString(cell: RawCell): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) return dateText(cell);
  return String(cell).trim();
}

export function parseImportNumber(raw: RawCell): number | null {
  if (raw === null || raw === undefined || typeof raw === "boolean") return null;
  if (raw instanceof Date) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }

  let text = String(raw).trim();
  if (!text) return null;

  // Reject date-looking strings (e.g. 01.05.2026 or 2026-05-01)
  if (
    /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/.test(text) ||
    /^\d{4}-\d{1,2}-\d{1,2}$/.test(text)
  ) {
    return null;
  }

  // Reject percentage-only strings (e.g. "25%" or "4,5 %")
  if (/%$/.test(text)) return null;

  let negative = false;
  // Accounting negative format: (1 200,00)
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1).trim();
  }

  // Normalize Unicode minus/en-dash
  text = text.replace(/[\u2212\u2013\u2014]/g, "-");

  // Strip currency codes/symbols and Norwegian ",-" ending
  text = text
    .replace(/,-$/g, "")
    .replace(/\b(nok|sek|dkk|eur|usd|gbp|kr\.?)\b/gi, "")
    .replace(/[€$£]/g, "")
    .trim();

  if (!text) return null;

  if (text.startsWith("-")) {
    negative = true;
    text = text.slice(1).trim();
  } else if (text.endsWith("-")) {
    negative = true;
    text = text.slice(0, -1).trim();
  } else if (text.startsWith("+")) {
    text = text.slice(1).trim();
  }

  // Remove spaces and non-breaking spaces used as thousands separators
  const compact = text.replace(/[\s\u00A0\u202F']/g, "");
  if (!compact || !/^[0-9.,]+$/.test(compact)) return null;

  // Reject strings that look like 11-digit Norwegian bank account numbers or KID
  const digitsOnly = compact.replace(/[.,]/g, "");
  if (digitsOnly.length >= 10 && !compact.includes(",") && !compact.includes(".")) {
    return null;
  }

  const lastDot = compact.lastIndexOf(".");
  const lastComma = compact.lastIndexOf(",");
  let normalized = compact;

  if (lastDot >= 0 && lastComma >= 0) {
    if (lastDot > lastComma) {
      normalized = compact.replace(/,/g, "");
    } else {
      normalized = compact.replace(/\./g, "").replace(",", ".");
    }
  } else if (lastComma >= 0) {
    const commaParts = compact.split(",");
    if (
      commaParts.length === 2 &&
      commaParts[1].length === 3 &&
      commaParts[0].length <= 3 &&
      Number(commaParts[0]) > 0
    ) {
      // Ambiguous like "1,200" vs "1,200" — treat 3 trailing digits with <=3 leading digits as thousands if English style, unless it has leading zero
      normalized = commaParts.join("");
    } else if (commaParts.length > 2) {
      normalized = commaParts.join("");
    } else {
      normalized = compact.replace(",", ".");
    }
  } else if (lastDot >= 0) {
    const dotParts = compact.split(".");
    if (dotParts.length > 2) {
      normalized = dotParts.join("");
    } else if (
      dotParts.length === 2 &&
      dotParts[1].length === 3 &&
      dotParts[0].length >= 1 &&
      dotParts[0].length <= 3 &&
      Number(dotParts[0]) > 0
    ) {
      // Norwegian/European thousands separator like "12.500"
      normalized = dotParts.join("");
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  return negative ? -Math.abs(parsed) : parsed;
}

function parseDateCell(raw: RawCell): { date?: string; monthKey?: string } {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return { date: dateText(raw), monthKey: toMonthKey(raw) };
  }
  const text = cellToString(raw);
  if (!text) return {};
  const dmy = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dd = String(day).padStart(2, "0");
      const mm = String(month).padStart(2, "0");
      return { date: `${dd}.${mm}.${year}`, monthKey: `${year}-${mm}` };
    }
  }
  const ymd = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (ymd) {
    const year = Number(ymd[1]);
    const month = Number(ymd[2]);
    const day = Number(ymd[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const dd = String(day).padStart(2, "0");
      const mm = String(month).padStart(2, "0");
      return { date: `${dd}.${mm}.${year}`, monthKey: `${year}-${mm}` };
    }
  }
  return {};
}

function parsePeriodHint(rawText: string): Period | null {
  const norm = normalizeSearchText(rawText);
  if (!norm) return null;
  if (
    /\b(engangs|enkeltpost|engang|one[\s-]?time|once|single)\b/.test(norm)
  ) {
    return "once";
  }
  if (/\b(kvartal|kvartalsvis|quarter|quarterly|qtr|pr\.?\s*kvartal)\b/.test(norm)) {
    return "quarter";
  }
  if (
    /\b(ar|arlig|arssum|per\s+ar|pr\.?\s*ar|year|yearly|annual|annually|pa)\b/.test(
      norm,
    ) ||
    /\/ar\b|\/yr\b/.test(norm)
  ) {
    return "year";
  }
  if (
    /\b(maned|manedlig|mnd|per\s+mnd|pr\.?\s*mnd|month|monthly|mo)\b/.test(norm) ||
    /\/mnd\b|\/mo\b/.test(norm)
  ) {
    return "month";
  }
  return null;
}

function parseExplicitTargetKind(rawText: string): ImportTargetKind | null {
  const norm = normalizeSearchText(rawText);
  if (!norm) return null;
  if (
    /^(inntekt|inntekter|lonn|income|incomes|earning|earnings|revenue)$/.test(
      norm,
    )
  ) {
    return "income";
  }
  if (/^(forsikring|forsikringer|insurance|insurances|policy)$/.test(norm)) {
    return "insurance";
  }
  if (
    /^(abonnement|abonnementer|abo|subscription|subscriptions|membership|medlemskap)$/.test(
      norm,
    )
  ) {
    return "subscription";
  }
  if (
    /^(sparing|sparemal|buffer|sparekonto|investering|saving|savings|goal|goals|investment)$/.test(
      norm,
    )
  ) {
    return "goal";
  }
  if (
    /^(utgift|utgifter|kostnad|kostnader|fast utgift|faste utgifter|variabel utgift|expense|expenses|cost|costs|bill|bills)$/.test(
      norm,
    )
  ) {
    return "expense";
  }
  return null;
}

function detectSectionHeader(row: RawRow): SectionState | null {
  const nonEmpty = row.map(cellToString).filter(Boolean);
  if (nonEmpty.length === 0 || nonEmpty.length > 2) return null;

  // Must not contain a numeric amount
  for (const cell of row) {
    if (parseImportNumber(cell) !== null) return null;
  }

  const label = nonEmpty[0].replace(/[:\-–—]+$/, "").trim();
  if (!label || label.length > 48) return null;
  const norm = normalizeSearchText(label);

  if (SUMMARY_PREFIX_RE.test(norm) || SUMMARY_EXACT_RE.test(norm)) return null;

  if (
    /^(inntekt|inntekter|faste inntekter|variabel inntekt|income|incomes|monthly income)$/.test(
      norm,
    )
  ) {
    return { kind: "income", expenseGroupHint: null };
  }
  if (/^(forsikring|forsikringer|insurance|insurances)$/.test(norm)) {
    return { kind: "insurance", expenseGroupHint: null };
  }
  if (
    /^(abonnement|abonnementer|faste tjenester|stromming|subscriptions?|memberships?)$/.test(
      norm,
    )
  ) {
    return { kind: "subscription", expenseGroupHint: null };
  }
  if (
    /^(sparing|sparemal|sparing og investering|investering|investeringer|buffer|savings?|savings?\s+goals?|investments?)$/.test(
      norm,
    )
  ) {
    return { kind: "goal", expenseGroupHint: null };
  }
  if (
    /^(utgift|utgifter|faste utgifter|variable utgifter|faste kostnader|kostnader|regninger|expenses?|fixed expenses?|variable expenses?|bills|costs)$/.test(
      norm,
    )
  ) {
    return { kind: "expense", expenseGroupHint: null };
  }

  // Expense sub-group section headers (e.g. "Bolig", "Mat og husholdning", "Transport", "Barn", "Gjeld")
  const expenseGroup = matchExpenseGroupLabel(label);
  if (expenseGroup && expenseGroup !== "Annet") {
    return { kind: "expense", expenseGroupHint: expenseGroup };
  }

  return null;
}

function matchExpenseGroupLabel(raw: string): string | null {
  const norm = normalizeSearchText(raw);
  if (!norm) return null;
  const map: [RegExp, string][] = [
    [/^(bolig|bo|hus|hus og hjem|housing|home)$/, "Bolig"],
    [
      /^(mat|mat og husholdning|mat og dagligvarer|dagligvarer|husholdning|food|food & household|food and household|groceries)$/,
      "Mat og husholdning",
    ],
    [/^(barn|familie|children|kids)$/, "Barn"],
    [/^(transport|bil|bil og transport|reise til jobb|car|commute)$/, "Transport"],
    [
      /^(helse|helse og personlig|personlig|health|health & personal|health and personal|personal)$/,
      "Helse og personlig",
    ],
    [
      /^(fritid|fritid og reise|reise|ferie|hobby|leisure|leisure & travel|leisure and travel|travel)$/,
      "Fritid og reise",
    ],
    [/^(gjeld|lan|kreditt|debt|loans?)$/, "Gjeld"],
    [/^(annet|diverse|ovrig|other|misc)$/, "Annet"],
  ];
  for (const [re, group] of map) {
    if (re.test(norm)) return group;
  }
  for (const [group] of EXPENSE_TYPES) {
    if (group === "Forsikringer" || group === "Abonnement") continue;
    if (normalizeSearchText(group) === norm) return group;
  }
  return null;
}

function matchIncomeGroupLabel(raw: string): string | null {
  const norm = normalizeSearchText(raw);
  if (!norm) return null;
  const map: [RegExp, string][] = [
    [/^(arbeid|lonn|jobb|work|salary|employment)$/, "Arbeid"],
    [/^(bedrift|bedrift og naering|naering|business|self[\s-]?employed)$/, "Bedrift og næring"],
    [/^(trygd|trygd og pensjon|pensjon|nav|benefits|benefits & pension|pension)$/, "Trygd og pensjon"],
    [/^(familie|familie og studier|studier|family|family & studies|studies)$/, "Familie og studier"],
    [/^(kapital|kapital og eiendom|eiendom|utleie|capital|capital & property|property)$/, "Kapital og eiendom"],
    [/^(annet|other)$/, "Annet"],
  ];
  for (const [re, group] of map) {
    if (re.test(norm)) return group;
  }
  for (const [group] of INCOME_TYPES) {
    if (normalizeSearchText(group) === norm) return group;
  }
  return null;
}

function matchSubscriptionGroupLabel(raw: string): string | null {
  const norm = normalizeSearchText(raw);
  if (!norm) return null;
  const map: [RegExp, string][] = [
    [/^(tv|tv og stromming|stromming|streaming|tv & streaming|video)$/, "TV og strømming"],
    [/^(lyd|lyd og musikk|musikk|audio|music|audio & music)$/, "Lyd og musikk"],
    [/^(mobil|telefon|mobile|phone)$/, "Mobil"],
    [/^(internett|bredband|fiber|internet|broadband)$/, "Internett"],
    [/^(avis|avis og magasin|nyheter|news|news & magazines|magazines)$/, "Avis og magasin"],
    [/^(sky|sky, ki og apper|ki|apper|programvare|cloud|cloud, ai & apps|software|apps)$/, "Sky, KI og apper"],
    [/^(trening|gym|fitness)$/, "Trening"],
    [/^(medlemskap|membership|memberships)$/, "Medlemskap"],
    [/^(gaming|spill)$/, "Gaming"],
    [/^(hverdag|hverdag og bil|everyday|everyday & car)$/, "Hverdag og bil"],
    [/^(annet|other)$/, "Annet"],
  ];
  for (const [re, group] of map) {
    if (re.test(norm)) return group;
  }
  for (const [group] of SUBSCRIPTION_TYPES) {
    if (normalizeSearchText(group) === norm) return group;
  }
  return null;
}

function matchGoalCategoryLabel(raw: string): GoalCategory | null {
  const norm = normalizeSearchText(raw);
  if (!norm) return null;
  const map: [RegExp, GoalCategory][] = [
    [/^(buffer|bufferkonto|nodfond|emergency|emergency fund)$/, "Buffer"],
    [/^(sparekonto|bsu|hoyrente|savings? account)$/, "Sparekonto"],
    [/^(fond|indeksfond|aksjefond|rentefond|funds?|index fund|etf)$/, "Fond"],
    [/^(aksjer|aksje|enkeltaksjer|stocks?|equities|shares?)$/, "Aksjer"],
    [/^(pensjon|ips|epk|pension|retirement)$/, "Pensjon"],
    [/^(sparemal|sparing|savings? goal|goal)$/, "Sparemål"],
  ];
  for (const [re, cat] of map) {
    if (re.test(norm)) return cat;
  }
  for (const cat of GOAL_CATEGORIES) {
    if (normalizeSearchText(cat) === norm) return cat;
  }
  return null;
}

function detectInsuranceProvider(text: string): string {
  const norm = normalizeSearchText(text);
  if (!norm) return "";
  for (const provider of INSURANCE_PROVIDERS) {
    if (provider === "Annet selskap") continue;
    const pNorm = normalizeSearchText(provider);
    if (pNorm.length <= 2) {
      // Short names like "If" need word boundaries
      const re = new RegExp(`(^|\\b)${pNorm}(\\b|$)`);
      if (re.test(norm)) return provider;
    } else if (norm.includes(pNorm)) {
      return provider;
    }
  }
  return "";
}

function classifyItem(params: {
  name: string;
  explicitType?: string;
  explicitCategory?: string;
  section: SectionState;
  signedAmount: number;
  hasInOutCols: boolean;
  customCategories?: AppData["customCategories"];
}): {
  targetKind: ImportTargetKind;
  category: string;
  origin?: string;
  confidence: ImportConfidence;
} {
  const {
    name,
    explicitType,
    explicitCategory,
    section,
    signedAmount,
    hasInOutCols,
    customCategories,
  } = params;

  const combinedNorm = normalizeSearchText(`${name} ${explicitCategory || ""}`);
  const nameNorm = normalizeSearchText(name);
  const catText = (explicitCategory || "").trim();

  // 1. Determine targetKind
  let targetKind: ImportTargetKind | null = parseExplicitTargetKind(
    explicitType || "",
  );
  let kindFromExplicit = Boolean(targetKind);

  if (!targetKind && catText) {
    // Check if explicit category itself strongly indicates a kind
    if (parseExplicitTargetKind(catText)) {
      targetKind = parseExplicitTargetKind(catText);
    } else if (matchGoalCategoryLabel(catText)) {
      targetKind = "goal";
    } else if (matchSubscriptionGroupLabel(catText) && matchSubscriptionGroupLabel(catText) !== "Annet") {
      targetKind = "subscription";
    } else if (
      matchIncomeGroupLabel(catText) &&
      matchIncomeGroupLabel(catText) !== "Annet"
    ) {
      targetKind = "income";
    } else if (
      matchExpenseGroupLabel(catText) &&
      matchExpenseGroupLabel(catText) !== "Annet"
    ) {
      targetKind = "expense";
    }
  }

  if (!targetKind && section.kind) {
    targetKind = section.kind;
  }

  // Catalog matching on item name
  const subMatch = matchCategoryInput("subscription", name, customCategories);
  const insMatch = matchCategoryInput("insurance", name, customCategories);
  const incMatch = matchCategoryInput("income", name, customCategories);
  const expMatch = matchCategoryInput("expense", name, customCategories);

  if (!targetKind) {
    if (hasInOutCols && signedAmount > 0) {
      targetKind = "income";
    } else if (insMatch.status === "matched") {
      targetKind = "insurance";
    } else if (subMatch.status === "matched") {
      targetKind = "subscription";
    } else if (incMatch.status === "matched") {
      targetKind = "income";
    } else if (
      /\b(forsikring|innbo|kasko|ulykke|uføre|ufore|insurance|policy)\b/.test(
        combinedNorm,
      )
    ) {
      targetKind = "insurance";
    } else if (
      /\b(sparing|sparemal|buffer|bufferkonto|sparekonto|bsu|indeksfond|aksjefond|fondssparing|aksjesparing|pensjonssparing|ips|kron|nordnet|savings?|emergency fund)\b/.test(
        combinedNorm,
      )
    ) {
      targetKind = "goal";
    } else if (
      /\b(lonn|fastlonn|feriepenger|barnetrygd|stipend|dagpenger|sykepenger|foreldrepenger|kontantstotte|utbytte|leieinntekt|renteinntekt|honorar|salary|payroll|dividend)\b/.test(
        combinedNorm,
      )
    ) {
      targetKind = "income";
    } else if (
      /\b(spotify|netflix|tv\s*2\s*play|disney|viaplay|hbo|prime\s*video|apple\s*tv|youtube|storytel|fabel|bookbeat|podme|audible|telenor|telia|ice|talkmore|onecall|chilimobil|altibox|nextgentel|globalconnect|vg\+|aftenposten|icloud|google\s*one|microsoft\s*365|chatgpt|claude|adobe|dropbox|1password|vpn|sats|evo|fresh\s*fitness|feel24|treningssenter|obos|fagforening|dnt|naf|playstation|xbox|nintendo|discord|boligalarm|verisure|sector\s*alarm|matkasse|hellofresh|abonnement|subscription)\b/.test(
        combinedNorm,
      )
    ) {
      targetKind = "subscription";
    } else if (expMatch.status === "matched") {
      if (expMatch.match.group === "Forsikringer") targetKind = "insurance";
      else if (expMatch.match.group === "Abonnement") targetKind = "subscription";
      else targetKind = "expense";
    } else {
      targetKind = "expense";
    }
  }

  // Upgrade expense -> insurance/subscription when section is generic "expense" and name is clearly one
  if (
    targetKind === "expense" &&
    !kindFromExplicit &&
    !section.expenseGroupHint
  ) {
    if (
      insMatch.status === "matched" ||
      /\b(forsikring|insurance)\b/.test(nameNorm)
    ) {
      targetKind = "insurance";
    } else if (subMatch.status === "matched") {
      targetKind = "subscription";
    }
  }

  // 2. Determine canonical category & confidence for the chosen targetKind
  if (targetKind === "income") {
    const explicitGroup = matchIncomeGroupLabel(catText);
    if (explicitGroup) {
      return {
        targetKind,
        category: explicitGroup,
        origin: incMatch.status === "matched" ? incMatch.match.label : undefined,
        confidence: "high",
      };
    }
    if (incMatch.status === "matched" && incMatch.match.group) {
      return {
        targetKind,
        category: incMatch.match.group,
        origin: incMatch.match.label,
        confidence: "high",
      };
    }
    if (/\b(lonn|overtid|feriepenger|bonus|honorar|salary|payroll|wage)\b/.test(combinedNorm)) {
      return { targetKind, category: "Arbeid", confidence: "high" };
    }
    if (/\b(barnetrygd|foreldrepenger|barnebidrag|kontantstotte|stipend|studielan)\b/.test(combinedNorm)) {
      return { targetKind, category: "Familie og studier", confidence: "high" };
    }
    if (/\b(nav|trygd|sykepenger|aap|uforetrygd|dagpenger|pensjon|afp|bostotte)\b/.test(combinedNorm)) {
      return { targetKind, category: "Trygd og pensjon", confidence: "high" };
    }
    if (/\b(leieinntekt|utleie|rente|utbytte|aksje|fond|dividend|rental)\b/.test(combinedNorm)) {
      return { targetKind, category: "Kapital og eiendom", confidence: "high" };
    }
    if (/\b(faktura|salgsinntekt|naering|oppdrag|tilskudd|business|invoice)\b/.test(combinedNorm)) {
      return { targetKind, category: "Bedrift og næring", confidence: "high" };
    }
    return {
      targetKind,
      category: "Annet",
      confidence: kindFromExplicit || section.kind === "income" ? "medium" : "low",
    };
  }

  if (targetKind === "insurance") {
    const provider =
      detectInsuranceProvider(catText) ||
      detectInsuranceProvider(name) ||
      (catText &&
      !INSURANCE_TYPES.some(
        (t) => normalizeSearchText(t) === normalizeSearchText(catText),
      ) &&
      normalizeSearchText(catText) !== "forsikring" &&
      normalizeSearchText(catText) !== "forsikringer" &&
      normalizeSearchText(catText) !== "insurance"
        ? catText
        : "");
    const origin =
      insMatch.status === "matched" ? insMatch.match.label : undefined;
    return {
      targetKind,
      category: provider,
      origin,
      confidence:
        insMatch.status === "matched" || provider || kindFromExplicit
          ? "high"
          : "medium",
    };
  }

  if (targetKind === "subscription") {
    const explicitGroup = matchSubscriptionGroupLabel(catText);
    if (explicitGroup) {
      return {
        targetKind,
        category: explicitGroup,
        origin: subMatch.status === "matched" ? subMatch.match.label : undefined,
        confidence: "high",
      };
    }
    if (subMatch.status === "matched" && subMatch.match.group) {
      return {
        targetKind,
        category: subMatch.match.group,
        origin: subMatch.match.label,
        confidence: "high",
      };
    }
    if (/\b(netflix|tv\s*2|disney|viaplay|hbo|max|prime|apple\s*tv|skyshowtime|strim|youtube\s*premium|stromming|streaming)\b/.test(combinedNorm)) {
      return { targetKind, category: "TV og strømming", confidence: "high" };
    }
    if (/\b(spotify|apple\s*music|tidal|storytel|fabel|bookbeat|podme|audible|musikk|lydbok)\b/.test(combinedNorm)) {
      return { targetKind, category: "Lyd og musikk", confidence: "high" };
    }
    if (/\b(telenor|telia|ice|talkmore|onecall|chilimobil|happybytes|plussmobil|mobil)\b/.test(combinedNorm)) {
      return { targetKind, category: "Mobil", confidence: "high" };
    }
    if (/\b(altibox|bredband|fiber|internett|globalconnect|nextgentel|allente|internet)\b/.test(combinedNorm)) {
      return { targetKind, category: "Internett", confidence: "high" };
    }
    if (/\b(vg|aftenposten|dn|dagbladet|e24|schibsted|amedia|morgenbladet|avis|news)\b/.test(combinedNorm)) {
      return { targetKind, category: "Avis og magasin", confidence: "high" };
    }
    if (/\b(icloud|google\s*one|microsoft\s*365|chatgpt|claude|adobe|dropbox|1password|vpn|sky|app)\b/.test(combinedNorm)) {
      return { targetKind, category: "Sky, KI og apper", confidence: "high" };
    }
    if (/\b(sats|evo|fresh\s*fitness|feel24|friskis|trening|gym|fitness)\b/.test(combinedNorm)) {
      return { targetKind, category: "Trening", confidence: "high" };
    }
    if (/\b(fagforening|obos|dnt|naf|fadder|medlemskap|membership)\b/.test(combinedNorm)) {
      return { targetKind, category: "Medlemskap", confidence: "high" };
    }
    if (/\b(playstation|xbox|nintendo|ea\s*play|discord|gaming)\b/.test(combinedNorm)) {
      return { targetKind, category: "Gaming", confidence: "high" };
    }
    if (/\b(boligalarm|verisure|sector\s*alarm|matkasse|hellofresh|linse|bilvask|ladeabonnement)\b/.test(combinedNorm)) {
      return { targetKind, category: "Hverdag og bil", confidence: "high" };
    }
    return {
      targetKind,
      category: "Annet",
      confidence: kindFromExplicit || section.kind === "subscription" ? "medium" : "low",
    };
  }

  if (targetKind === "goal") {
    const explicitCat =
      matchGoalCategoryLabel(catText) || matchGoalCategoryLabel(name);
    if (explicitCat) {
      return { targetKind, category: explicitCat, confidence: "high" };
    }
    if (/(buffer|nodfond|emergency)/.test(combinedNorm)) {
      return { targetKind, category: "Buffer", confidence: "high" };
    }
    if (/(bsu|hoyrente|sparekonto|fastrente)/.test(combinedNorm)) {
      return { targetKind, category: "Sparekonto", confidence: "high" };
    }
    if (/(indeksfond|aksjefond|rentefond|fondssparing|kombinasjonsfond|\bfond\b|\betf\b|\bkron\b)/.test(combinedNorm)) {
      return { targetKind, category: "Fond", confidence: "high" };
    }
    if (/(aksjespar|enkeltaksj|utbytteaksj|\baksje|\bask\b|nordnet|\bstock|\bshare)/.test(combinedNorm)) {
      return { targetKind, category: "Aksjer", confidence: "high" };
    }
    if (/(pensjon|\bips\b|\bepk\b|pension|retirement)/.test(combinedNorm)) {
      return { targetKind, category: "Pensjon", confidence: "high" };
    }
    return {
      targetKind,
      category: "Sparemål",
      confidence: kindFromExplicit || section.kind === "goal" ? "medium" : "low",
    };
  }

  // targetKind === "expense"
  const explicitGroup = matchExpenseGroupLabel(catText);
  if (explicitGroup) {
    return {
      targetKind,
      category: explicitGroup,
      origin:
        expMatch.status === "matched" && expMatch.match.group === explicitGroup
          ? expMatch.match.label
          : undefined,
      confidence: "high",
    };
  }

  if (
    expMatch.status === "matched" &&
    expMatch.match.group &&
    expMatch.match.group !== "Forsikringer" &&
    expMatch.match.group !== "Abonnement"
  ) {
    return {
      targetKind,
      category: expMatch.match.group,
      origin: expMatch.match.label,
      confidence: "high",
    };
  }

  if (section.expenseGroupHint) {
    return {
      targetKind,
      category: section.expenseGroupHint,
      confidence: "high",
    };
  }

  // Keyword heuristics for common Norwegian & English expenses
  if (
    /\b(boliglan|huslan|husleie|leie|felleskostnad|fellesutgift|strom|nettleie|tibber|fjordkraft|hafslund|elvia|kommunale|eiendomsskatt|vedlikehold|oppussing|rent|mortgage|electricity|utilities)\b/.test(
      combinedNorm,
    )
  ) {
    return { targetKind, category: "Bolig", confidence: "high" };
  }
  if (
    /\b(mat|dagligvare|kolonial|kiwi|rema|meny|coop|extra|obs|bunnpris|spar|oda|joker|husholdning|restaurant|kafe|kaffe|foodora|wolt|mobler|ikea|groceries|food|dining)\b/.test(
      combinedNorm,
    )
  ) {
    return { targetKind, category: "Mat og husholdning", confidence: "high" };
  }
  if (
    /\b(barnehage|sfo|aks|barneklaer|barneutstyr|fritidsaktivitet|barnebidrag|childcare|daycare|kids)\b/.test(
      combinedNorm,
    )
  ) {
    return { targetKind, category: "Barn", confidence: "high" };
  }
  if (
    /\b(billan|drivstoff|bensin|diesel|lading|elbil|circle\s*k|uno[\s-]?x|bom|bompenger|autopass|parkering|easypark|verksted|bilhold|kollektiv|ruter|vy|atb|skyss|kolumbus|brakar|buss|tog|taxi|uber|fuel|parking|transit|car)\b/.test(
      combinedNorm,
    )
  ) {
    return { targetKind, category: "Transport", confidence: "high" };
  }
  if (
    /\b(lege|fastlege|tannlege|fysio|kiropraktor|apotek|medisin|briller|optiker|frisor|hudpleie|klaer|sko|zalando|doctor|dentist|pharmacy|clothing|haircut)\b/.test(
      combinedNorm,
    )
  ) {
    return { targetKind, category: "Helse og personlig", confidence: "high" };
  }
  if (
    /\b(ferie|reise|fly|sas|norwegian|hotell|airbnb|hobby|kino|konsert|kultur|uteliv|vinmonopolet|travel|vacation|leisure|hotel)\b/.test(
      combinedNorm,
    )
  ) {
    return { targetKind, category: "Fritid og reise", confidence: "high" };
  }
  if (
    /\b(studielan|lanekassen|forbrukslan|kredittkort|klarna|gjeld|nedbetaling|debt|credit\s*card|loan)\b/.test(
      combinedNorm,
    )
  ) {
    return { targetKind, category: "Gjeld", confidence: "high" };
  }
  if (
    /\b(kjaeledyr|hund|katt|veterinaer|gave|gaver|veldedighet|skatt|restskatt|uforutsett|pet|charity|gift|tax)\b/.test(
      combinedNorm,
    )
  ) {
    return { targetKind, category: "Annet", confidence: "medium" };
  }

  return {
    targetKind,
    category: "Annet",
    confidence: kindFromExplicit || section.kind === "expense" ? "medium" : "low",
  };
}

function detectColumnMap(rows: RawRow[]): ColumnMap | null {
  const maxScan = Math.min(rows.length, 12);

  for (let r = 0; r < maxScan; r += 1) {
    const row = rows[r];
    if (!row || row.length < 2) continue;

    let nameCol = -1;
    let typeCol = -1;
    let categoryCol = -1;
    let amountCol = -1;
    let inCol = -1;
    let outCol = -1;
    let periodCol = -1;
    let dateCol = -1;
    let noteCol = -1;
    let averageCol = -1;
    const monthCols: number[] = [];

    for (let c = 0; c < row.length; c += 1) {
      const text = cellToString(row[c]);
      if (!text) continue;
      const norm = normalizeSearchText(text);

      if (MONTH_HEADER_TOKENS.has(norm) || /^(jan|feb|mar|apr|mai|may|jun|jul|aug|sep|okt|oct|nov|des|dec)[\s./-]*\d{2,4}$/.test(norm)) {
        monthCols.push(c);
        continue;
      }

      if (typeCol < 0 && /^(type|art|posttype|kind|inntekt\/utgift|retning)$/.test(norm)) {
        typeCol = c;
      } else if (
        nameCol < 0 &&
        /^(navn|post|beskrivelse|forklaring|tekst|tittel|mottaker|butikk|leverandor|name|item|description|merchant|title|payee|what)$/.test(
          norm,
        )
      ) {
        nameCol = c;
      } else if (
        categoryCol < 0 &&
        /^(kategori|gruppe|selskap|underkategori|category|group|provider)$/.test(
          norm,
        )
      ) {
        categoryCol = c;
      } else if (
        inCol < 0 &&
        /^(inn|inn pa konto|godskrevet|kredit|credit|inflow|inntekt)$/.test(norm)
      ) {
        inCol = c;
      } else if (
        outCol < 0 &&
        /^(ut|ut fra konto|belastet|debet|debit|outflow|utgift)$/.test(norm)
      ) {
        outCol = c;
      } else if (
        averageCol < 0 &&
        /^(snitt|gjennomsnitt|per mnd|pr\.?\s*mnd|mnd\.?\s*snitt|average|avg|monthly)$/.test(
          norm,
        )
      ) {
        averageCol = c;
      } else if (
        amountCol < 0 &&
        /^(belop|sum|pris|kostnad|kr|nok|verdi|manedsbelop|belop\s*\(.*\)|amount|price|cost|value|total|budget|budsjett)$/.test(
          norm,
        )
      ) {
        amountCol = c;
      } else if (
        periodCol < 0 &&
        /^(periode|frekvens|intervall|hyppighet|period|frequency|interval)$/.test(
          norm,
        )
      ) {
        periodCol = c;
      } else if (
        dateCol < 0 &&
        /^(dato|bokfort|rentedato|forfall|date|posted|transaction date)$/.test(
          norm,
        )
      ) {
        dateCol = c;
      } else if (
        noteCol < 0 &&
        /^(notat|kommentar|merknad|detaljer|note|notes|comment|memo)$/.test(
          norm,
        )
      ) {
        noteCol = c;
      }
    }

    const hasAmountSignal =
      amountCol >= 0 ||
      inCol >= 0 ||
      outCol >= 0 ||
      averageCol >= 0 ||
      monthCols.length >= 3;
    const headerHits =
      (nameCol >= 0 ? 1 : 0) +
      (typeCol >= 0 ? 1 : 0) +
      (categoryCol >= 0 ? 1 : 0) +
      (amountCol >= 0 ? 1 : 0) +
      (inCol >= 0 ? 1 : 0) +
      (outCol >= 0 ? 1 : 0) +
      (periodCol >= 0 ? 1 : 0) +
      (dateCol >= 0 ? 1 : 0) +
      (monthCols.length >= 3 ? 2 : 0);

    if (hasAmountSignal && headerHits >= 2) {
      return {
        headerRowIndex: r,
        nameCol,
        typeCol,
        categoryCol,
        amountCol,
        inCol,
        outCol,
        periodCol,
        dateCol,
        noteCol,
        monthCols,
        averageCol,
      };
    }
  }

  return null;
}

function findDuplicateInAppData(
  item: { name: string; category: string; monthly: number; targetKind: ImportTargetKind },
  existing?: AppData,
): string | undefined {
  if (!existing) return undefined;
  const itemNorm = normalizeSearchText(item.name);

  const amountClose = (a: number, b: number) =>
    Math.abs(a - b) <= Math.max(25, Math.max(a, b) * 0.05);

  if (item.targetKind === "income") {
    const match = existing.incomes.find(
      (x) =>
        normalizeSearchText(x.name) === itemNorm &&
        amountClose(x.monthly, item.monthly),
    );
    return match?.name;
  }

  if (item.targetKind === "expense") {
    const match = existing.expenses.find(
      (x) =>
        normalizeSearchText(x.name) === itemNorm &&
        amountClose(x.monthly, item.monthly),
    );
    return match?.name;
  }

  if (item.targetKind === "insurance") {
    const match = existing.insurance.find(
      (x) =>
        (normalizeSearchText(x.type) === itemNorm ||
          (x.provider &&
            item.category &&
            normalizeSearchText(x.provider) === normalizeSearchText(item.category) &&
            amountClose(x.monthly, item.monthly))) &&
        amountClose(x.monthly, item.monthly),
    );
    return match ? `${match.type}${match.provider ? ` (${match.provider})` : ""}` : undefined;
  }

  if (item.targetKind === "subscription") {
    const match = existing.subscriptions.find(
      (x) =>
        normalizeSearchText(x.name) === itemNorm &&
        amountClose(x.monthly, item.monthly),
    );
    return match?.name;
  }

  if (item.targetKind === "goal") {
    const match = existing.goals.find(
      (x) =>
        normalizeSearchText(x.name) === itemNorm &&
        amountClose(x.monthly, item.monthly),
    );
    return match?.name;
  }

  return undefined;
}

export function parseRowsToImportResult(params: {
  rows: RawRow[];
  source: ImportSourceKind;
  fileName?: string;
  sheets?: ImportSheetInfo[];
  selectedSheet?: string;
  existingData?: AppData;
}): ImportParseResult {
  const {
    rows,
    source,
    fileName,
    sheets = [],
    selectedSheet,
    existingData,
  } = params;

  const items: ImportDraftItem[] = [];
  const skippedRows: ImportSkippedRow[] = [];
  const warnings: ImportParseWarning[] = [];

  if (!rows.length) {
    return {
      source,
      fileName,
      sheets,
      selectedSheet,
      items: [],
      skippedRows: [],
      warnings: ["empty_sheet"],
    };
  }

  const colMap = detectColumnMap(rows);
  let section: SectionState = { kind: null, expenseGroupHint: null };
  let multiMonthAveraged = false;

  const headerPeriodHint =
    colMap && colMap.amountCol >= 0
      ? parsePeriodHint(cellToString(rows[colMap.headerRowIndex]?.[colMap.amountCol]))
      : null;

  const startRow = colMap ? colMap.headerRowIndex + 1 : 0;

  if (colMap) {
    skippedRows.push({
      rowNumber: colMap.headerRowIndex + 1,
      text: rows[colMap.headerRowIndex]
        .map(cellToString)
        .filter(Boolean)
        .join(" · "),
      reason: "header",
    });
  }

  for (let r = startRow; r < rows.length; r += 1) {
    const row = rows[r] || [];
    const nonEmptyCells = row
      .map((cell, idx) => ({ idx, text: cellToString(cell), raw: cell }))
      .filter((c) => c.text.length > 0);

    if (nonEmptyCells.length === 0) {
      continue;
    }

    // Check section header row
    const detectedSection = detectSectionHeader(row);
    if (detectedSection) {
      section = detectedSection;
      skippedRows.push({
        rowNumber: r + 1,
        text: nonEmptyCells[0].text,
        reason: "header",
      });
      continue;
    }

    const rowPreview = nonEmptyCells
      .slice(0, 3)
      .map((c) => c.text)
      .join(" · ");

    // Extract fields using column map or positional heuristics
    let name = "";
    let explicitType = "";
    let explicitCategory = "";
    let note = "";
    let period: Period | null = null;
    let signedAmount: number | null = null;
    let dateInfo: { date?: string; monthKey?: string } = {};

    if (colMap) {
      explicitType = colMap.typeCol >= 0 ? cellToString(row[colMap.typeCol]) : "";
      explicitCategory =
        colMap.categoryCol >= 0 ? cellToString(row[colMap.categoryCol]) : "";
      note = colMap.noteCol >= 0 ? cellToString(row[colMap.noteCol]) : "";
      dateInfo = colMap.dateCol >= 0 ? parseDateCell(row[colMap.dateCol]) : {};

      if (colMap.periodCol >= 0) {
        period = parsePeriodHint(cellToString(row[colMap.periodCol]));
      }

      if (colMap.nameCol >= 0) {
        name = cellToString(row[colMap.nameCol]);
      } else {
        // Fallback: first non-numeric text cell not used by type/date/amount
        const textCandidate = nonEmptyCells.find(
          (c) =>
            c.idx !== colMap.typeCol &&
            c.idx !== colMap.dateCol &&
            c.idx !== colMap.periodCol &&
            parseImportNumber(c.raw) === null,
        );
        name = textCandidate?.text || "";
      }

      if (!name && explicitCategory) {
        name = explicitCategory;
      }

      // Amount extraction
      if (colMap.inCol >= 0 || colMap.outCol >= 0) {
        const inVal = colMap.inCol >= 0 ? parseImportNumber(row[colMap.inCol]) : null;
        const outVal = colMap.outCol >= 0 ? parseImportNumber(row[colMap.outCol]) : null;
        if (inVal !== null && Math.abs(inVal) > 0) {
          signedAmount = Math.abs(inVal);
        } else if (outVal !== null && Math.abs(outVal) > 0) {
          signedAmount = -Math.abs(outVal);
        }
      } else if (colMap.averageCol >= 0) {
        signedAmount = parseImportNumber(row[colMap.averageCol]);
      } else if (colMap.monthCols.length >= 3) {
        const monthNums = colMap.monthCols
          .map((c) => parseImportNumber(row[c]))
          .filter((v): v is number => v !== null && Math.abs(v) > 0);
        if (monthNums.length > 0) {
          const avg =
            monthNums.reduce((acc, v) => acc + v, 0) / monthNums.length;
          signedAmount = Math.round(avg);
          multiMonthAveraged = true;
          period = "month";
        }
      } else if (colMap.amountCol >= 0) {
        signedAmount = parseImportNumber(row[colMap.amountCol]);
      }
    } else {
      // Positional / free-form budget sheet (no explicit header row)
      const numericCells: { idx: number; value: number }[] = [];
      const textCells: { idx: number; text: string }[] = [];

      for (const cell of nonEmptyCells) {
        const parsedDate = parseDateCell(cell.raw);
        if (parsedDate.date && !dateInfo.date) {
          dateInfo = parsedDate;
          continue;
        }
        const n = parseImportNumber(cell.raw);
        if (n !== null) {
          numericCells.push({ idx: cell.idx, value: n });
        } else {
          textCells.push({ idx: cell.idx, text: cell.text });
        }
      }

      if (textCells.length === 0 || numericCells.length === 0) {
        if (textCells.length > 0) {
          skippedRows.push({
            rowNumber: r + 1,
            text: rowPreview,
            reason: "no_amount",
          });
        }
        continue;
      }

      // Check if first text cell is an explicit type ("Inntekt", "Utgift", etc.)
      if (textCells.length >= 2 && parseExplicitTargetKind(textCells[0].text)) {
        explicitType = textCells[0].text;
        name = textCells[1].text;
        if (textCells.length >= 3) {
          const maybePeriod = parsePeriodHint(textCells[2].text);
          if (maybePeriod) period = maybePeriod;
          else explicitCategory = textCells[2].text;
        }
        if (textCells.length >= 4) {
          const maybePeriod = parsePeriodHint(textCells[3].text);
          if (maybePeriod && !period) period = maybePeriod;
          else note = textCells[3].text;
        }
      } else {
        name = textCells[0].text;
        for (let t = 1; t < textCells.length; t += 1) {
          const txt = textCells[t].text;
          const maybePeriod = parsePeriodHint(txt);
          if (maybePeriod && !period) {
            period = maybePeriod;
          } else if (!explicitCategory) {
            explicitCategory = txt;
          } else if (!note) {
            note = txt;
          }
        }
      }

      // If multiple numeric columns (e.g. Monthly | Yearly), check if second is ~12x first
      if (
        numericCells.length === 2 &&
        Math.abs(numericCells[0].value) > 0 &&
        Math.abs(numericCells[1].value / numericCells[0].value - 12) < 0.15
      ) {
        signedAmount = numericCells[0].value;
        if (!period) period = "month";
      } else if (numericCells.length >= 3) {
        const nonZero = numericCells
          .map((c) => c.value)
          .filter((v) => Math.abs(v) > 0);
        if (nonZero.length >= 3) {
          signedAmount = Math.round(
            nonZero.reduce((a, b) => a + b, 0) / nonZero.length,
          );
          multiMonthAveraged = true;
          period = "month";
        } else {
          signedAmount = numericCells[0].value;
        }
      } else {
        signedAmount = numericCells[0].value;
      }
    }

    const nameNorm = normalizeSearchText(name);
    if (!nameNorm) {
      skippedRows.push({
        rowNumber: r + 1,
        text: rowPreview,
        reason: "empty",
      });
      continue;
    }

    // Filter out summary / total rows
    if (SUMMARY_PREFIX_RE.test(nameNorm) || SUMMARY_EXACT_RE.test(nameNorm)) {
      skippedRows.push({
        rowNumber: r + 1,
        text: rowPreview,
        reason: "summary",
      });
      continue;
    }

    // Filter out internal account transfers (unless explicitly in a savings section)
    if (section.kind !== "goal" && TRANSFER_RE.test(nameNorm)) {
      skippedRows.push({
        rowNumber: r + 1,
        text: rowPreview,
        reason: "transfer",
      });
      continue;
    }

    if (signedAmount === null || Math.abs(signedAmount) <= 0) {
      skippedRows.push({
        rowNumber: r + 1,
        text: rowPreview,
        reason: "no_amount",
      });
      continue;
    }

    if (items.length >= MAX_IMPORT_ITEMS) {
      if (!warnings.includes("truncated_rows")) {
        warnings.push("truncated_rows");
      }
      break;
    }

    const resolvedPeriod: Period =
      period ||
      parsePeriodHint(name) ||
      parsePeriodHint(note) ||
      headerPeriodHint ||
      "month";

    const absAmount = Math.round(Math.abs(signedAmount) * 100) / 100;
    const monthly = Math.round(periodToMonthly(absAmount, resolvedPeriod) * 100) / 100;

    const classification = classifyItem({
      name,
      explicitType,
      explicitCategory,
      section,
      signedAmount,
      hasInOutCols: Boolean(colMap && (colMap.inCol >= 0 || colMap.outCol >= 0)),
      customCategories: existingData?.customCategories,
    });

    const duplicateOf = findDuplicateInAppData(
      {
        name,
        category: classification.category,
        monthly,
        targetKind: classification.targetKind,
      },
      existingData,
    );

    items.push({
      id: uid("imp"),
      name,
      amount: absAmount,
      period: resolvedPeriod,
      monthly,
      targetKind: classification.targetKind,
      category: classification.category,
      origin: classification.origin,
      note: note || undefined,
      date: dateInfo.date,
      monthKey: dateInfo.monthKey,
      confidence: classification.confidence,
      duplicateOf,
      selected: !duplicateOf,
      sourceRow: r + 1,
    });
  }

  if (multiMonthAveraged) {
    warnings.push("multi_month_averaged");
  }

  return {
    source,
    fileName,
    sheets,
    selectedSheet,
    items,
    skippedRows,
    warnings,
  };
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function detectDelimiter(lines: string[]): string {
  const sample = lines.slice(0, 10);
  const candidates = [";", "\t", "|", ","];
  let best = ";";
  let bestScore = -1;

  for (const delim of candidates) {
    let score = 0;
    for (const line of sample) {
      const count = splitDelimitedLine(line, delim).length - 1;
      if (count > 0) score += count;
    }
    // Prefer semicolon and tab over comma when tied (Norwegian decimals use comma)
    const tieBoost = delim === ";" ? 0.4 : delim === "\t" ? 0.3 : delim === "|" ? 0.2 : 0;
    if (score > 0 && score + tieBoost > bestScore) {
      bestScore = score + tieBoost;
      best = delim;
    }
  }

  return best;
}

export function parseCsvTextToRows(rawText: string): RawRow[] {
  const cleaned = rawText
    .replace(/^\uFEFF/, "")
    .replace(/^```[a-zA-Z]*\r?\n/, "")
    .replace(/\r?\n```\s*$/, "")
    .trim();

  if (!cleaned) return [];

  const rawLines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (!rawLines.length) return [];

  // Handle Markdown pipe tables cleanly (e.g. copied directly from ChatGPT / Claude / Gemini)
  const isMarkdownTable = rawLines.filter((l) => l.includes("|")).length >= 2;
  if (isMarkdownTable) {
    const rows: RawRow[] = [];
    for (const line of rawLines) {
      if (!line.includes("|")) continue;
      const trimmed = line.replace(/^\|/, "").replace(/\|$/, "");
      // Skip markdown divider rows like |---|---|---|
      if (/^[\s|:\-]+$/.test(trimmed)) continue;
      rows.push(trimmed.split("|").map((c) => c.trim()));
    }
    return rows;
  }

  const delimiter = detectDelimiter(rawLines);
  return rawLines.map((line) => splitDelimitedLine(line, delimiter));
}

export function parseCsvOrPastedText(params: {
  text: string;
  source?: "csv" | "paste";
  fileName?: string;
  existingData?: AppData;
}): ImportParseResult {
  const rows = parseCsvTextToRows(params.text);
  return parseRowsToImportResult({
    rows,
    source: params.source ?? "csv",
    fileName: params.fileName,
    existingData: params.existingData,
  });
}

export function parseExcelBase64(params: {
  base64: string;
  fileName?: string;
  sheetName?: string;
  existingData?: AppData;
}): ImportParseResult {
  const workbook = XLSX.read(params.base64, {
    type: "base64",
    cellDates: true,
  });

  const sheets: ImportSheetInfo[] = workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];
    const sheetRows = sheet
      ? (XLSX.utils.sheet_to_json<RawRow>(sheet, {
          header: 1,
          defval: null,
          blankrows: false,
        }) as RawRow[])
      : [];
    return { name, rowCount: sheetRows.length };
  });

  if (!sheets.length) {
    return {
      source: "excel",
      fileName: params.fileName,
      sheets: [],
      items: [],
      skippedRows: [],
      warnings: ["empty_sheet"],
    };
  }

  // Pick requested sheet, or first non-empty sheet
  const chosenName =
    (params.sheetName && workbook.SheetNames.includes(params.sheetName)
      ? params.sheetName
      : sheets.find((s) => s.rowCount > 0)?.name || sheets[0].name);

  const worksheet = workbook.Sheets[chosenName];
  const rows = worksheet
    ? (XLSX.utils.sheet_to_json<RawRow>(worksheet, {
        header: 1,
        defval: null,
        blankrows: false,
      }) as RawRow[])
    : [];

  return parseRowsToImportResult({
    rows,
    source: "excel",
    fileName: params.fileName,
    sheets,
    selectedSheet: chosenName,
    existingData: params.existingData,
  });
}
