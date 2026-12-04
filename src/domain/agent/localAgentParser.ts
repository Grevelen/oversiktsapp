import type {
  AppData,
  AppLocale,
  BudgetType,
  GoalCategory,
  Period,
  Person,
  PersonFilter,
  PersonSplit,
} from "../types";
import { INSURANCE_PROVIDERS, resolveBudgetType } from "../catalogs";
import { calculateBudget } from "../budgetEngine";
import { matchCategoryInput } from "../categoryMatcher";
import {
  dateText,
  kr,
  normalizeSearchText,
  parseDate,
  periodToMonthly,
  toMonthKey,
  uid,
} from "../formatters";
import { normalizeSplits } from "../peopleEngine";
import { translateCategory } from "../../i18n/translations";
import type {
  AgentChangeSet,
  AgentOperation,
  AgentQueryMetric,
  AgentTargetScope,
  AgentTurnResult,
} from "./agentTypes";
import { simulateAgentOperations } from "./agentExecutor";

export type LocalAgentContext = {
  data: AppData;
  activeMonthKey?: string;
  personFilter?: PersonFilter;
  locale?: AppLocale;
  now?: Date;
};

type ExistingItemRef = {
  scope: AgentTargetScope;
  id: string;
  name: string;
  normName: string;
  monthly: number;
  period: Period;
  saved?: number;
};

const ADVICE_PATTERNS: RegExp[] = [
  /\b(bor jeg|skal jeg|anbefal\w*|hvilke[nt]? (aksje|fond|bank|lan|forsikring|krypto)|investeringsrad|finansrad|binde rent\w*|kjope aksje\w*|kjope bitcoin|kjope krypto|hva bor jeg investere)\b/,
  /\b(should i (buy|invest|fix|refinance|switch)|which (stock|fund|etf|bank|loan|crypto)|investment advice|financial advice|recommend a (fund|stock|bank|loan))\b/,
];

const SIMULATE_PREFIX =
  /^(hva skjer hvis|hva hvis|hva om|simuler|tenk om|what happens if|what if|simulate)\b[\s:,-]*/i;

const INCOME_KEYWORDS = [
  "inntekt",
  "lonn",
  "fastlonn",
  "utbetaling",
  "bonus",
  "barnetrygd",
  "stipend",
  "pensjon",
  "leieinntekt",
  "faktura",
  "omsetning",
  "salg",
  "tilskudd",
  "salary",
  "income",
  "paycheck",
  "revenue",
  "invoice",
  "retainer",
  "grant",
];

const INSURANCE_KEYWORDS = [
  "forsikring",
  "innbo",
  "bilforsikring",
  "reiseforsikring",
  "husforsikring",
  "livsforsikring",
  "uforeforsikring",
  "barneforsikring",
  "dyreforsikring",
  "yrkesskade",
  "ansvarsforsikring",
  "insurance",
  "policy",
];

const SUBSCRIPTION_KEYWORDS = [
  "abonnement",
  "abo",
  "streaming",
  "stromming",
  "netflix",
  "spotify",
  "viaplay",
  "disney",
  "hbo",
  "max",
  "tv2",
  "youtube",
  "icloud",
  "chatgpt",
  "claude",
  "gemini",
  "sats",
  "treningssenter",
  "mobilabonnement",
  "fiken",
  "tripletex",
  "slack",
  "notion",
  "figma",
  "microsoft 365",
  "subscription",
  "membership",
  "saas",
];

const GOAL_KEYWORDS = [
  "spar ",
  "sparing",
  "sparemal",
  "buffer",
  "sparekonto",
  "indeksfond",
  "fondssparing",
  "aksjesparing",
  "feriefond",
  "skattekonto",
  "mva-konto",
  "driftsbuffer",
  "likviditetsreserve",
  "save ",
  "saving",
  "savings",
  "emergency fund",
  "tax buffer",
  "reserve",
];

function getExamples(locale: AppLocale, budgetType: BudgetType): string[] {
  if (locale === "en") {
    if (budgetType === "business") {
      return [
        "Add software Fiken 499/mo",
        "What if payroll increases by 25 000?",
        "How much is left over?",
        "Remove Slack",
      ];
    }
    return [
      "Electricity 1 850/mo and Netflix 199",
      "What if rent increases to 18 500?",
      "Save 3 000/mo to emergency fund",
      "How much are my subscriptions?",
    ];
  }
  if (budgetType === "business") {
    return [
      "Legg til Fiken 499 kr/mnd",
      "Hva hvis lønn øker med 25 000 kr?",
      "Hvor mye har vi til overs?",
      "Oppdater saldo på driftsbuffer til 250 000 kr",
    ];
  }
  return [
    "Strøm 1 850 kr/mnd og Netflix 199 kr",
    "Hva hvis husleie øker til 18 500 kr?",
    "Spar 3 000 kr/mnd til buffer",
    "Hva koster abonnementene mine?",
  ];
}

function listExistingItems(data: AppData): ExistingItemRef[] {
  const refs: ExistingItemRef[] = [];
  for (const item of data.incomes) {
    refs.push({
      scope: "income",
      id: item.id,
      name: item.name,
      normName: normalizeSearchText(item.name),
      monthly: item.monthly,
      period: item.registeredPeriod ?? "month",
    });
  }
  for (const item of data.expenses) {
    refs.push({
      scope: "expense",
      id: item.id,
      name: item.name,
      normName: normalizeSearchText(item.name),
      monthly: item.monthly,
      period: item.registeredPeriod ?? "month",
    });
  }
  for (const item of data.insurance) {
    const label = item.provider && item.provider !== "Ikke registrert"
      ? `${item.type} ${item.provider}`
      : item.type;
    refs.push({
      scope: "insurance",
      id: item.id,
      name: item.type,
      normName: normalizeSearchText(label),
      monthly: item.monthly,
      period: item.registeredPeriod ?? "month",
    });
  }
  for (const item of data.subscriptions) {
    refs.push({
      scope: "subscription",
      id: item.id,
      name: item.name,
      normName: normalizeSearchText(item.name),
      monthly: item.monthly,
      period: item.registeredPeriod ?? "month",
    });
  }
  for (const item of data.goals) {
    refs.push({
      scope: "goal",
      id: item.id,
      name: item.name,
      normName: normalizeSearchText(item.name),
      monthly: item.monthly,
      period: "month",
      saved: item.saved,
    });
  }
  return refs;
}

function findMatchingExistingItem(
  query: string,
  refs: ExistingItemRef[],
  preferredScopes?: AgentTargetScope[],
): ExistingItemRef | null {
  const norm = normalizeSearchText(query).replace(/\s+/g, " ").trim();
  if (!norm || norm.length < 2) return null;

  const pool =
    preferredScopes && preferredScopes.length > 0
      ? refs.filter((r) => preferredScopes.includes(r.scope))
      : refs;

  let best: { ref: ExistingItemRef; score: number } | null = null;

  for (const ref of pool) {
    const exactBase = normalizeSearchText(ref.name);
    const enBase = normalizeSearchText(translateCategory(ref.name, "en"));
    let score = 0;

    if (exactBase === norm || enBase === norm) {
      score = 100;
    } else if (
      exactBase.startsWith(norm) ||
      norm.startsWith(exactBase) ||
      enBase.startsWith(norm)
    ) {
      score = 80;
    } else if (
      ref.normName.includes(norm) ||
      (exactBase.length >= 3 && norm.includes(exactBase)) ||
      (enBase.length >= 3 && norm.includes(enBase))
    ) {
      score = 60;
    } else {
      const tokens = norm.split(" ").filter((t) => t.length >= 3);
      const hits = tokens.filter(
        (t) => ref.normName.includes(t) || enBase.includes(t),
      ).length;
      if (hits > 0 && hits === tokens.length) {
        score = 50;
      }
    }

    if (score > 0 && (!best || score > best.score)) {
      best = { ref, score };
    }
  }

  return best ? best.ref : null;
}

function parseAmountToken(raw: string): number {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/kr|nok|sek|dkk|eur|usd|gbp|€|\$|£/gi, "");

  if (cleaned.endsWith("k")) {
    const base = parseFloat(cleaned.slice(0, -1).replace(",", "."));
    return Number.isFinite(base) ? Math.round(base * 1000) : 0;
  }

  // Handle thousand dots like "18.500" vs decimal dot "199.50"
  const normalized =
    /^\d{1,3}(\.\d{3})+$/.test(cleaned)
      ? cleaned.replace(/\./g, "")
      : cleaned.replace(",", ".");

  const val = parseFloat(normalized);
  return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 0;
}

function extractAmount(clause: string): { amount: number; stripped: string } | null {
  // Ignore percentage tokens like "60/40" or "50%"
  const withoutRatios = clause.replace(/\b\d{1,3}\s*\/\s*\d{1,3}\b/g, "   ");
  const withoutPct = withoutRatios.replace(/\b\d{1,3}\s*%/g, "   ");

  const match = withoutPct.match(
    /(?:(?:€|\$|£)\s*)?(\d{1,3}(?:[\s.]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?k?)(?:\s*(?:kr|nok|sek|dkk|eur|usd|gbp|€|\$|£))?/i,
  );
  if (!match) return null;

  const amount = parseAmountToken(match[1]);
  if (amount <= 0) return null;

  const fullToken = match[0];
  const idx = clause.indexOf(fullToken);
  const stripped =
    idx >= 0
      ? `${clause.slice(0, idx)} ${clause.slice(idx + fullToken.length)}`
      : clause.replace(fullToken, " ");

  return { amount, stripped };
}

function extractPeriod(clause: string): { period: Period; stripped: string } {
  const rules: { pattern: RegExp; period: Period }[] = [
    {
      pattern:
        /\b(engangsutgift|engangsinntekt|engangskostnad|engangs|enkeltpost|enkeltkjop|one-time|onetime|once|single)\b/i,
      period: "once",
    },
    {
      pattern:
        /(?:\/|\bper\s+|\bi\s+)?\b(ar|aret|arlig|arspris|yr|year|yearly|annually)\b/i,
      period: "year",
    },
    {
      pattern:
        /(?:\/|\bper\s+|\bi\s+)?\b(kvartal|kvartalsvis|quarter|quarterly)\b/i,
      period: "quarter",
    },
    {
      pattern:
        /(?:\/|\bper\s+|\bi\s+)?\b(mnd|maned|maneden|manedlig|mo|month|monthly)\b/i,
      period: "month",
    },
  ];

  // Test against normalized diacritics-folded string while stripping original span
  const norm = normalizeSearchText(clause);
  for (const rule of rules) {
    if (rule.pattern.test(norm)) {
      const stripped = clause
        .replace(
          /(?:\/\s*)?(?:per\s+|i\s+)?(?:engangsutgift|engangsinntekt|engangskostnad|engangs|enkeltpost|enkeltkjøp|one-time|onetime|once|single|årspris|årlig|året|år|yr|year|yearly|annually|kvartalsvis|kvartal|quarter|quarterly|månedlig|måneden|måned|mnd|mo|month|monthly)\b/gi,
          " ",
        )
        .replace(/\s+/g, " ")
        .trim();
      return { period: rule.period, stripped };
    }
  }

  return { period: "month", stripped: clause };
}

function extractPersonSplits(
  clause: string,
  people: Person[],
): { splits?: PersonSplit[]; stripped: string } {
  if (!people.length) return { stripped: clause };

  const normClause = normalizeSearchText(clause);
  const matchedPeople: { person: Person; pos: number }[] = [];

  for (const person of people) {
    const normName = normalizeSearchText(person.name);
    if (!normName || normName.length < 2) continue;
    const escaped = normName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`\\b${escaped}\\b`, "i");
    const m = re.exec(normClause);
    if (m) {
      matchedPeople.push({ person, pos: m.index });
    }
  }

  if (matchedPeople.length === 0) return { stripped: clause };
  matchedPeople.sort((a, b) => a.pos - b.pos);

  // Check for explicit split ratio like "60/40" or "70 / 30"
  const ratioMatch = clause.match(/\b(\d{1,3})\s*\/\s*(\d{1,3})\b/);
  let splits: PersonSplit[] | undefined;

  if (matchedPeople.length >= 2 && ratioMatch) {
    const a = Number(ratioMatch[1]);
    const b = Number(ratioMatch[2]);
    if (a > 0 && b > 0) {
      splits = normalizeSplits([
        { personId: matchedPeople[0].person.id, share: a },
        { personId: matchedPeople[1].person.id, share: b },
      ]);
    }
  } else if (matchedPeople.length >= 2) {
    const even = 100 / matchedPeople.length;
    splits = normalizeSplits(
      matchedPeople.map((m) => ({ personId: m.person.id, share: even })),
    );
  } else if (matchedPeople.length === 1) {
    splits = [{ personId: matchedPeople[0].person.id, share: 100 }];
  }

  // Strip split phrase cleanly from name candidate
  let stripped = clause
    .replace(
      /\b(delt|fordelt|splitt(?:et)?|split)\s*(\d{1,3}\s*\/\s*\d{1,3})?\s*(mellom|between|pa|på)?/gi,
      " ",
    )
    .replace(/\b(\d{1,3})\s*\/\s*(\d{1,3})\b/g, " ")
    .replace(/\b(avdeling|department)\b/gi, " ");

  for (const m of matchedPeople) {
    const escaped = m.person.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    stripped = stripped.replace(
      new RegExp(`(?:\\b(?:for|til|mellom|og|and|between)\\s+)?\\b${escaped}\\b`, "gi"),
      " ",
    );
  }

  stripped = stripped
    .replace(/\b(mellom|between|og|and)\s*$/gi, " ")
    .replace(/\s+/g, " ")
    .trim();

  return { splits, stripped };
}

function detectInsuranceProvider(clause: string): {
  provider?: string;
  stripped: string;
} {
  const norm = normalizeSearchText(clause);
  for (const provider of INSURANCE_PROVIDERS) {
    const normProv = normalizeSearchText(provider);
    if (!normProv || normProv === "annet") continue;
    const escaped = normProv.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(norm)) {
      const origEscaped = provider.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const stripped = clause
        .replace(new RegExp(`(?:\\b(?:hos|fra|med|from|at)\\s+)?\\b${origEscaped}\\b`, "gi"), " ")
        .replace(/\s+/g, " ")
        .trim();
      return { provider, stripped };
    }
  }
  return { stripped: clause };
}

function inferGoalCategory(norm: string): GoalCategory {
  if (/\b(buffer|nodfond|emergency|driftsbuffer|likviditet)\b/.test(norm)) {
    return "Buffer";
  }
  if (/\b(sparekonto|hoyrente|savings account|skattekonto|mva)\b/.test(norm)) {
    return "Sparekonto";
  }
  if (/\b(fond|indeks|etf|fund)\b/.test(norm)) {
    return "Fond";
  }
  if (/\b(aksje|stock|equity)\b/.test(norm)) {
    return "Aksjer";
  }
  if (/\b(pensjon|ips|pension|retirement)\b/.test(norm)) {
    return "Pensjon";
  }
  return "Sparemål";
}

function cleanItemName(raw: string): string {
  const cleaned = raw
    .replace(
      /^(?:legg til|legg inn|registrer|opprett|ny|nytt|nye|add|create|new|log|track|spar|sparing|save|saving)\b[\s:,-]*/i,
      "",
    )
    .replace(/^(?:en|et|ei|a|an|to|til|pa|på|for|som|utgift|inntekt|abonnement|forsikring|expense|income|subscription|insurance)\b\s+/i, "")
    .replace(/\b(pa|på|til|for|hos|fra|i|med|ex\.?\s*mva|eks\.?\s*mva)\s*$/i, "")
    .replace(/^[,.:;\-\/]+|[,.:;\-\/]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function classifyAddClause(
  rawClause: string,
  nameCandidate: string,
  data: AppData,
  budgetType: BudgetType,
): {
  scope: AgentTargetScope;
  category: string;
  origin?: string;
  provider?: string;
  displayName: string;
} {
  const normFull = normalizeSearchText(rawClause);
  const { provider, stripped: withoutProvider } = detectInsuranceProvider(nameCandidate);
  const cleanName = cleanItemName(withoutProvider) || cleanItemName(nameCandidate);
  const normName = normalizeSearchText(cleanName);

  // 1. Explicit goal / savings signal
  const isGoalHint =
    /^(spar|sparing|save|saving)\b/.test(normFull) ||
    GOAL_KEYWORDS.some((kw) => normFull.includes(kw));
  if (isGoalHint && !normFull.includes("forsikring")) {
    const goalCat = inferGoalCategory(normFull);
    return {
      scope: "goal",
      category: goalCat,
      displayName: cleanName || goalCat,
    };
  }

  // 2. Explicit insurance signal or recognized insurance provider
  const insMatch = matchCategoryInput("insurance", cleanName, data.customCategories, {
    budgetType,
  });
  const isInsuranceHint =
    Boolean(provider) ||
    INSURANCE_KEYWORDS.some((kw) => normFull.includes(kw)) ||
    insMatch.status === "matched";
  if (isInsuranceHint) {
    const matchedLabel =
      insMatch.status === "matched" ? insMatch.match.label : cleanName || "Forsikring";
    return {
      scope: "insurance",
      category: provider || "Ikke registrert",
      provider: provider || "Ikke registrert",
      origin: matchedLabel,
      displayName: matchedLabel,
    };
  }

  // 3. Explicit subscription signal or subscription catalog match
  const subMatch = matchCategoryInput("subscription", cleanName, data.customCategories, {
    budgetType,
  });
  const isSubHint =
    subMatch.status === "matched" ||
    SUBSCRIPTION_KEYWORDS.some((kw) => normFull.includes(kw));
  if (isSubHint) {
    return {
      scope: "subscription",
      category:
        subMatch.status === "matched"
          ? subMatch.match.group || "Annet"
          : "Annet",
      displayName:
        subMatch.status === "matched" ? subMatch.match.label : cleanName,
    };
  }

  // 4. Income catalog match or income keywords
  const incMatch = matchCategoryInput("income", cleanName, data.customCategories, {
    budgetType,
  });
  const isIncomeHint =
    incMatch.status === "matched" ||
    INCOME_KEYWORDS.some((kw) => normFull.includes(kw));
  if (isIncomeHint && !/\b(utgift|kostnad|expense|cost)\b/.test(normFull)) {
    return {
      scope: "income",
      category:
        incMatch.status === "matched"
          ? incMatch.match.group || "Annet"
          : budgetType === "business"
            ? "Salg og fakturering"
            : "Arbeid",
      origin: incMatch.status === "matched" ? incMatch.match.label : undefined,
      displayName:
        incMatch.status === "matched" ? incMatch.match.label : cleanName,
    };
  }

  // 5. Default to expense with smart category match
  const expMatch = matchCategoryInput("expense", cleanName, data.customCategories, {
    budgetType,
  });
  if (expMatch.status === "matched") {
    return {
      scope: "expense",
      category: expMatch.match.group || "Annet",
      origin: expMatch.match.label,
      displayName: expMatch.match.label,
    };
  }

  // Keyword fallback for common Nordic expense categories
  let fallbackCategory = "Annet";
  if (/\b(bolig|husleie|leie|strom|nettleie|boliglan|kommunal|felleskost|rent|mortgage|electric|power)\b/.test(normName)) {
    fallbackCategory = budgetType === "business" ? "Lokaler og drift" : "Bolig";
  } else if (/\b(mat|dagligvare|rema|kiwi|meny|coop|grocer|food|kaffe)\b/.test(normName)) {
    fallbackCategory = "Mat og husholdning";
  } else if (/\b(bil|bensin|diesel|lading|bom|kollektiv|ruter|tog|transport|fuel|transit)\b/.test(normName)) {
    fallbackCategory = budgetType === "business" ? "Transport og reise" : "Transport";
  } else if (/\b(barnehage|sfo|barn|childcare|daycare)\b/.test(normName)) {
    fallbackCategory = "Barn";
  } else if (/\b(tannlege|lege|apotek|frisor|helse|dentist|doctor|health)\b/.test(normName)) {
    fallbackCategory = "Helse og personlig";
  } else if (/\b(ferie|reise|restaurant|kino|fritid|travel|dining)\b/.test(normName)) {
    fallbackCategory = "Fritid og reise";
  } else if (/\b(lan|gjeld|studielan|kreditt|debt|loan)\b/.test(normName)) {
    fallbackCategory = "Gjeld";
  }

  return {
    scope: "expense",
    category: fallbackCategory,
    displayName: cleanName,
  };
}

function splitClauses(input: string, people: Person[]): string[] {
  // Protect "mellom Ola og Sara" / "between Ola and Sara" from splitting
  let protectedText = input.trim();
  const placeholders: string[] = [];

  if (people.length >= 2) {
    const namesPattern = people
      .map((p) => p.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|");
    const pairRe = new RegExp(
      `((?:mellom|between)\\s+(?:${namesPattern})\\s+(?:og|and)\\s+(?:${namesPattern})|(?:${namesPattern})\\s+(?:og|and)\\s+(?:${namesPattern}))`,
      "gi",
    );
    protectedText = protectedText.replace(pairRe, (match) => {
      const idx = placeholders.push(match) - 1;
      return `__PAIR_${idx}__`;
    });
  }

  const rawParts = protectedText
    .split(/\s*(?:\n+|;|,\s+(?:og|and)\s+|\s+(?:og|and)\s+(?=(?:legg|add|fjern|slett|remove|delete|ok|øk|endre|sett|reduser|spar|save|oppdater|update|[a-zæøåÆØÅ]+\s+\d)))\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);

  return rawParts.map((part) =>
    part.replace(/__PAIR_(\d+)__/g, (_, idx) => placeholders[Number(idx)] ?? ""),
  );
}

function parseSingleClause(
  clause: string,
  data: AppData,
  existingRefs: ExistingItemRef[],
  activeMonthKey: string,
  budgetType: BudgetType,
  now: Date,
): AgentOperation | null {
  const trimmed = clause.trim();
  if (!trimmed) return null;
  const norm = normalizeSearchText(trimmed);

  // 1. Update goal balance snapshot: "oppdater saldo på buffer til 85 000"
  if (/\b(saldo|balance)\b/.test(norm)) {
    const amtRes = extractAmount(trimmed);
    if (amtRes) {
      const nameGuess = amtRes.stripped
        .replace(
          /\b(oppdater|endre|sett|ny|update|set|new|saldo|balance|pa|på|til|to|for|sparing|sparemal|goal)\b/gi,
          " ",
        )
        .replace(/\s+/g, " ")
        .trim();
      const matchedGoal = findMatchingExistingItem(nameGuess, existingRefs, ["goal"]);
      if (matchedGoal) {
        return {
          id: uid("op"),
          kind: "record_goal_balance",
          goalId: matchedGoal.id,
          goalName: matchedGoal.name,
          previousSaved: matchedGoal.saved ?? 0,
          nextSaved: amtRes.amount,
          date: dateText(now),
        };
      }
    }
  }

  // 2. Remove existing item: "fjern Netflix", "slett Viaplay", "remove Spotify"
  const removeMatch = norm.match(
    /^(?:fjern|slett|avslutt|si opp|kutt|remove|delete|cancel|drop)\s+(.+)$/,
  );
  if (removeMatch) {
    const targetQuery = removeMatch[1]
      .replace(/\b(abonnement|abonnementet|forsikring|forsikringen|utgift|utgiften|post|posten|subscription|insurance|expense)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const matched = findMatchingExistingItem(targetQuery, existingRefs);
    if (matched) {
      return {
        id: uid("op"),
        kind: "remove_item",
        scope: matched.scope,
        targetId: matched.id,
        targetName: matched.name,
        previousMonthly: matched.monthly,
      };
    }
    return null;
  }

  // 3. Relative update of existing item: "øk strøm med 400", "reduser mat med 1 000"
  const relMatch = norm.match(
    /^(?:ok|oek|pluss|increase|raise)\s+(.+?)\s+(?:med|by)\s+(.+)$|^(?:reduser|senk|kutt|mink|decrease|reduce|cut|lower)\s+(.+?)\s+(?:med|by)\s+(.+)$|(.+?)\s+(?:oker|øker|increases)\s+(?:med|by)\s+(.+)$|(.+?)\s+(?:reduseres|synker|decreases)\s+(?:med|by)\s+(.+)$/,
  );
  if (relMatch) {
    const isDecrease = Boolean(relMatch[3] || relMatch[7]);
    const targetRaw = relMatch[1] || relMatch[3] || relMatch[5] || relMatch[7] || "";
    const amountPart = relMatch[2] || relMatch[4] || relMatch[6] || relMatch[8] || "";
    const amtRes = extractAmount(amountPart);
    if (amtRes) {
      const { period } = extractPeriod(amountPart);
      const deltaMonthly = periodToMonthly(amtRes.amount, period);
      const matched = findMatchingExistingItem(targetRaw, existingRefs);
      if (matched) {
        const nextMonthly = Math.max(
          0,
          Math.round((matched.monthly + (isDecrease ? -deltaMonthly : deltaMonthly)) * 100) / 100,
        );
        return {
          id: uid("op"),
          kind: "update_item",
          scope: matched.scope,
          targetId: matched.id,
          targetName: matched.name,
          previousMonthly: matched.monthly,
          nextAmount: nextMonthly,
          nextPeriod: "month",
        };
      }
      // If simulating a new increase like "lønn øker med 25 000" when no item matches, treat as add_item!
      if (!isDecrease) {
        const { splits, stripped: afterSplits } = extractPersonSplits(
          targetRaw,
          data.people,
        );
        const classified = classifyAddClause(trimmed, afterSplits, data, budgetType);
        if (classified.displayName) {
          return {
            id: uid("op"),
            kind: "add_item",
            scope: classified.scope,
            name: classified.displayName,
            amount: amtRes.amount,
            period,
            category: classified.category,
            origin: classified.origin,
            provider: classified.provider,
            splits,
            monthKey: period === "once" ? activeMonthKey : undefined,
          };
        }
      }
    }
  }

  // 4. Absolute update of existing item: "endre husleie til 16 500", "husleie øker til 18 500"
  const absMatch = norm.match(
    /^(?:endre|oppdater|sett|juster|ok|reduser|senk|change|update|set|adjust|increase|reduce)\s+(.+?)\s+(?:til|to)\s+(.+)$|^(.+?)\s+(?:oker|synker|endres|gar|increases|changes|goes)\s+(?:til|to)\s+(.+)$/,
  );
  if (absMatch) {
    const targetRaw = absMatch[1] || absMatch[3] || "";
    const valueRaw = absMatch[2] || absMatch[4] || "";
    const amtRes = extractAmount(valueRaw);
    if (amtRes) {
      const { period } = extractPeriod(valueRaw);
      const { splits } = extractPersonSplits(trimmed, data.people);
      const matched = findMatchingExistingItem(targetRaw, existingRefs);
      if (matched) {
        return {
          id: uid("op"),
          kind: "update_item",
          scope: matched.scope,
          targetId: matched.id,
          targetName: matched.name,
          previousMonthly: matched.monthly,
          nextAmount: amtRes.amount,
          nextPeriod: period,
          nextSplits: splits,
        };
      }
    }
  }

  // 5. Add new item: "Strøm 1 850 kr/mnd", "Legg til Netflix 199", "Spar 3 000/mnd til buffer"
  const amtRes = extractAmount(trimmed);
  if (!amtRes) return null;

  const { period, stripped: afterPeriod } = extractPeriod(amtRes.stripped);
  const { splits, stripped: afterSplits } = extractPersonSplits(
    afterPeriod,
    data.people,
  );

  const classified = classifyAddClause(trimmed, afterSplits, data, budgetType);
  if (!classified.displayName) return null;

  return {
    id: uid("op"),
    kind: "add_item",
    scope: classified.scope,
    name: classified.displayName,
    amount: amtRes.amount,
    period,
    category: classified.category,
    origin: classified.origin,
    provider: classified.provider,
    splits,
    monthKey: period === "once" ? activeMonthKey : undefined,
  };
}

function tryAnswerReadOnlyQuery(
  input: string,
  data: AppData,
  activeMonthKey: string,
  personFilter: PersonFilter,
  locale: AppLocale,
  budgetType: BudgetType,
  now: Date,
): AgentTurnResult | null {
  const norm = normalizeSearchText(input);
  const isEn = locale === "en";
  const isBusiness = budgetType === "business";
  const t = (nb: string, en: string) => (isEn ? en : nb);

  // Guardrail: financial / investment advice check
  if (ADVICE_PATTERNS.some((re) => re.test(norm))) {
    return {
      kind: "query",
      query: {
        headline: t(
          "Nøktern oversikt, ikke finansiell rådgivning",
          "Clear overview, not financial advice",
        ),
        detail: t(
          "Overs strukturerer og regner på tallene du selv legger inn, men gir ikke råd om investeringer, lån, skatt eller valg av leverandør. Du kan derimot simulere egne scenarier, for eksempel «Hva hvis sparing øker med 2 000 kr?».",
          "Overs organizes and calculates the figures you enter yourself, and does not provide investment, loan, tax, or provider advice. You can run what-if scenarios instead, such as “What if savings increase by 200?”.",
        ),
        metrics: [],
        nonAdvisoryNotice: true,
      },
    };
  }

  const hasAmount = /\d/.test(norm);
  // Don't hijack add/update commands that contain numbers unless clearly a question
  const isQuestionLike =
    input.trim().endsWith("?") ||
    /^(hvor|hva|hvordan|vis|status|oversikt|oppsummer|how|what|show|summary|status|list)\b/.test(
      norm,
    );
  if (!isQuestionLike && hasAmount) {
    return null;
  }

  const summary = calculateBudget(data, activeMonthKey, personFilter);

  // 1. Subscriptions query
  if (/\b(abonnement\w*|abo|subscription\w*|saas|programvare)\b/.test(norm)) {
    const monthly = Math.round(
      data.subscriptions.reduce((acc, s) => acc + s.monthly, 0),
    );
    const sorted = [...data.subscriptions].sort((a, b) => b.monthly - a.monthly);
    const top = sorted[0];
    const metrics: AgentQueryMetric[] = [
      { label: t("Per måned", "Per month"), value: kr(monthly), tone: "neutral" },
      { label: t("Per år", "Per year"), value: kr(monthly * 12), tone: "neutral" },
      {
        label: t("Antall avtaler", "Active items"),
        value: String(data.subscriptions.length),
      },
    ];
    if (top) {
      metrics.push({
        label: t("Største", "Largest"),
        value: `${top.name} (${kr(Math.round(top.monthly))})`,
      });
    }
    return {
      kind: "query",
      query: {
        headline: t("Abonnement", "Subscriptions"),
        detail:
          data.subscriptions.length === 0
            ? t(
                "Du har ingen registrerte abonnement i dette budsjettet ennå.",
                "You have no subscriptions recorded in this budget yet.",
              )
            : t(
                `Du har ${data.subscriptions.length} registrerte abonnement til sammen ${kr(monthly)}/mnd (${kr(monthly * 12)}/år).`,
                `You have ${data.subscriptions.length} recorded subscriptions totaling ${kr(monthly)}/mo (${kr(monthly * 12)}/yr).`,
              ),
        metrics,
      },
    };
  }

  // 2. Insurance query
  if (/\b(forsikring\w*|insurance|policies)\b/.test(norm)) {
    const monthly = Math.round(
      data.insurance.reduce((acc, i) => acc + i.monthly, 0),
    );
    const metrics: AgentQueryMetric[] = [
      { label: t("Per måned", "Per month"), value: kr(monthly) },
      { label: t("Per år", "Per year"), value: kr(monthly * 12) },
      {
        label: t("Antall avtaler", "Policies"),
        value: String(data.insurance.length),
      },
    ];
    return {
      kind: "query",
      query: {
        headline: t("Forsikringer", "Insurance"),
        detail:
          data.insurance.length === 0
            ? t(
                "Ingen forsikringer er registrert ennå.",
                "No insurance policies are recorded yet.",
              )
            : t(
                `Samlet forsikringskostnad er ${kr(monthly)}/mnd (${kr(monthly * 12)}/år) fordelt på ${data.insurance.length} avtaler.`,
                `Total insurance cost is ${kr(monthly)}/mo (${kr(monthly * 12)}/yr) across ${data.insurance.length} policies.`,
              ),
        metrics,
      },
    };
  }

  // 3. Renewals query
  if (/\b(forny\w*|utloper|utlop|renewal\w*|expir\w*)\b/.test(norm)) {
    const todayMs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    const upcoming: { name: string; date: string; days: number }[] = [];
    for (const ins of data.insurance) {
      const d = parseDate(ins.renewal || ins.expiryDate || "");
      if (!d) continue;
      const days = Math.round((d.getTime() - todayMs) / 86_400_000);
      if (days >= 0 && days <= 90) {
        upcoming.push({ name: ins.type, date: ins.renewal || ins.expiryDate || "", days });
      }
    }
    for (const sub of data.subscriptions) {
      const d = parseDate(sub.renewal || "");
      if (!d) continue;
      const days = Math.round((d.getTime() - todayMs) / 86_400_000);
      if (days >= 0 && days <= 90) {
        upcoming.push({ name: sub.name, date: sub.renewal, days });
      }
    }
    upcoming.sort((a, b) => a.days - b.days);

    return {
      kind: "query",
      query: {
        headline: t("Kommende fornyelser (90 dager)", "Upcoming renewals (90 days)"),
        detail:
          upcoming.length === 0
            ? t(
                "Ingen registrerte forsikringer eller abonnement fornyes de neste 90 dagene.",
                "No recorded policies or subscriptions renew within the next 90 days.",
              )
            : t(
                `${upcoming.length} avtaler fornyes i løpet av de neste 90 dagene.`,
                `${upcoming.length} agreements renew within the next 90 days.`,
              ),
        metrics: upcoming.slice(0, 4).map((u) => ({
          label: u.name,
          value: `${u.date} (${u.days} ${t("dager", "days")})`,
        })),
      },
    };
  }

  // 4. Savings / goals query
  if (/\b(sparing|spare\w*|buffer|likviditet|runway|saving\w*|goal\w*|reserve\w*)\b/.test(norm)) {
    const totalSaved = Math.round(
      data.goals.reduce((acc, g) => acc + g.saved, 0),
    );
    const totalMonthly = Math.round(summary.saving);
    const metrics: AgentQueryMetric[] = [
      {
        label: isBusiness ? t("Samlet reserve", "Total reserve") : t("Samlet spart", "Total saved"),
        value: kr(totalSaved),
        tone: "saving",
      },
      {
        label: isBusiness ? t("Avsetning / mnd", "Reserve / mo") : t("Fast sparing / mnd", "Monthly saving"),
        value: kr(totalMonthly),
        tone: "saving",
      },
      {
        label: t("Antall mål", "Active goals"),
        value: String(data.goals.length),
      },
    ];
    if (isBusiness && summary.expense > 0) {
      const runwayMonths = Math.round((totalSaved / summary.expense) * 10) / 10;
      metrics.push({
        label: "Runway",
        value: `${runwayMonths} ${t("mnd", "mo")}`,
        tone: runwayMonths >= 3 ? "positive" : "negative",
      });
    }
    return {
      kind: "query",
      query: {
        headline: isBusiness ? t("Likviditet og reserver", "Liquidity & reserves") : t("Sparing og sparemål", "Savings & goals"),
        detail: t(
          `Du har ${kr(totalSaved)} oppspart og setter av ${kr(totalMonthly)}/mnd (${kr(totalMonthly * 12)}/år).`,
          `You have ${kr(totalSaved)} saved and contribute ${kr(totalMonthly)}/mo (${kr(totalMonthly * 12)}/yr).`,
        ),
        metrics,
      },
    };
  }

  // 5. Top expenses query
  if (/\b(storste|dyreste|topp|top|biggest|largest)\b/.test(norm)) {
    const expenseRows = summary.rows
      .filter((r) => r.source !== "income" && r.source !== "saving")
      .sort((a, b) => b.monthly - a.monthly)
      .slice(0, 4);
    return {
      kind: "query",
      query: {
        headline: isBusiness ? t("Største kostnader", "Largest costs") : t("Største utgifter", "Largest expenses"),
        detail:
          expenseRows.length === 0
            ? t("Ingen utgifter registrert ennå.", "No expenses recorded yet.")
            : t(
                `Dine ${expenseRows.length} største utgiftsposter denne måneden:`,
                `Your ${expenseRows.length} largest expenses this month:`,
              ),
        metrics: expenseRows.map((row) => ({
          label: translateCategory(row.name, locale),
          value: `${kr(Math.round(row.monthly))}/${t("mnd", "mo")}`,
        })),
      },
    };
  }

  // 6. General overview / left-over status query
  if (
    /\b(til overs|overskudd|underskudd|status|oversikt|budsjett|resultat|margin|left over|surplus|deficit|overview|summary|balance)\b/.test(
      norm,
    )
  ) {
    const leftMonth = Math.round(summary.left);
    const leftYear = Math.round(summary.annual.left);
    const metrics: AgentQueryMetric[] = [
      {
        label: isBusiness ? t("Fritt overskudd / mnd", "Net surplus / mo") : t("Til overs / mnd", "Left over / mo"),
        value: kr(leftMonth),
        tone: leftMonth >= 0 ? "positive" : "negative",
      },
      {
        label: t("Per år", "Per year"),
        value: kr(leftYear),
        tone: leftYear >= 0 ? "positive" : "negative",
      },
      {
        label: isBusiness ? t("Omsetning", "Revenue") : t("Inntekter", "Income"),
        value: kr(Math.round(summary.income)),
      },
      {
        label: isBusiness ? t("Kostnader", "Costs") : t("Utgifter", "Expenses"),
        value: kr(Math.round(summary.expense)),
      },
    ];
    return {
      kind: "query",
      query: {
        headline: isBusiness ? t("Budsjettstatus", "Budget status") : t("Status for budsjettet", "Budget status"),
        detail: t(
          `Med ${kr(Math.round(summary.income))} i inntekter, ${kr(Math.round(summary.expense))} i utgifter og ${kr(Math.round(summary.saving))} i sparing har du ${kr(leftMonth)} til overs denne måneden.`,
          `With ${kr(Math.round(summary.income))} in income, ${kr(Math.round(summary.expense))} in expenses, and ${kr(Math.round(summary.saving))} in savings, you have ${kr(leftMonth)} left over this month.`,
        ),
        metrics,
      },
    };
  }

  return null;
}

/**
 * Main entry point for the deterministic local Overs agent.
 * Parses natural Norwegian/English commands, runs read-only queries,
 * simulates what-if scenarios, or returns an inspectable AgentChangeSet.
 */
export function interpretLocalAgentCommand(
  rawInput: string,
  ctx: LocalAgentContext,
): AgentTurnResult {
  const input = rawInput.trim();
  const locale: AppLocale = ctx.locale ?? ctx.data.locale ?? "nb";
  const budgetType = resolveBudgetType(ctx.data.budgetType);
  const activeMonthKey = ctx.activeMonthKey ?? toMonthKey(ctx.now);
  const personFilter: PersonFilter = ctx.personFilter ?? "all";
  const now = ctx.now ?? new Date();
  const isEn = locale === "en";
  const t = (nb: string, en: string) => (isEn ? en : nb);

  if (!input) {
    return {
      kind: "unrecognized",
      message: t(
        "Skriv en kommando, et spørsmål eller et hva-hvis-scenario.",
        "Enter a command, a question, or a what-if scenario.",
      ),
      examples: getExamples(locale, budgetType),
    };
  }

  // Check if explicitly a what-if simulation first
  const isSimulation = SIMULATE_PREFIX.test(input);
  const workingInput = isSimulation
    ? input.replace(SIMULATE_PREFIX, "").replace(/\?+$/, "").trim()
    : input;

  // Try read-only query if not an explicit simulation
  if (!isSimulation) {
    const queryResult = tryAnswerReadOnlyQuery(
      input,
      ctx.data,
      activeMonthKey,
      personFilter,
      locale,
      budgetType,
      now,
    );
    if (queryResult) return queryResult;
  }

  const existingRefs = listExistingItems(ctx.data);
  const clauses = splitClauses(workingInput, ctx.data.people);
  const operations: AgentOperation[] = [];
  const warnings: string[] = [];

  for (const clause of clauses) {
    const op = parseSingleClause(
      clause,
      ctx.data,
      existingRefs,
      activeMonthKey,
      budgetType,
      now,
    );
    if (op) {
      operations.push(op);
    } else if (clauses.length > 1) {
      warnings.push(
        t(
          `Forstod ikke delen: «${clause}»`,
          `Could not parse part: “${clause}”`,
        ),
      );
    }
  }

  if (operations.length === 0) {
    // One last fallback: maybe it's a read-only question phrased unusually
    const fallbackQuery = tryAnswerReadOnlyQuery(
      workingInput,
      ctx.data,
      activeMonthKey,
      personFilter,
      locale,
      budgetType,
      now,
    );
    if (fallbackQuery) return fallbackQuery;

    return {
      kind: "unrecognized",
      message: t(
        "Jeg fant ingen tydelig handling eller spørsmål i teksten. Prøv å ta med navn og beløp, eller spør om status.",
        "I could not identify a clear action or question. Include a name and amount, or ask for a budget summary.",
      ),
      examples: getExamples(locale, budgetType),
    };
  }

  const impact = simulateAgentOperations(
    ctx.data,
    operations,
    activeMonthKey,
    personFilter,
  );

  const changeSet: AgentChangeSet = {
    id: uid("cs"),
    sourceInput: input,
    mode: isSimulation ? "simulate" : "propose",
    operations,
    impact,
    warnings,
  };

  if (isSimulation) {
    const deltaSign = impact.deltaMonthlyLeft >= 0 ? "+" : "";
    const annualSign = impact.deltaAnnualLeft >= 0 ? "+" : "";
    return {
      kind: "query",
      query: {
        headline: t("Simulert resultat", "Simulated impact"),
        detail: t(
          `Ingenting er lagret ennå. Med denne endringen endres månedlig overskudd fra ${kr(impact.before.left)} til ${kr(impact.after.left)} (${deltaSign}${kr(impact.deltaMonthlyLeft)}/mnd).`,
          `Nothing has been saved. With this change, monthly left over moves from ${kr(impact.before.left)} to ${kr(impact.after.left)} (${deltaSign}${kr(impact.deltaMonthlyLeft)}/mo).`,
        ),
        metrics: [
          {
            label: t("Før / mnd", "Before / mo"),
            value: kr(impact.before.left),
          },
          {
            label: t("Etter / mnd", "After / mo"),
            value: kr(impact.after.left),
            tone: impact.after.left >= 0 ? "positive" : "negative",
          },
          {
            label: t("Endring / mnd", "Change / mo"),
            value: `${deltaSign}${kr(impact.deltaMonthlyLeft)}`,
            tone: impact.deltaMonthlyLeft >= 0 ? "positive" : "negative",
          },
          {
            label: t("Endring / år", "Change / yr"),
            value: `${annualSign}${kr(impact.deltaAnnualLeft)}`,
            tone: impact.deltaAnnualLeft >= 0 ? "positive" : "negative",
          },
        ],
        simulation: impact,
      },
      optionalProposal: { ...changeSet, mode: "propose" },
    };
  }

  const summary =
    operations.length === 1
      ? t("1 foreslått endring klar til godkjenning", "1 proposed change ready to apply")
      : t(
          `${operations.length} foreslåtte endringer klare til godkjenning`,
          `${operations.length} proposed changes ready to apply`,
        );

  return {
    kind: "proposal",
    summary,
    changeSet,
  };
}
