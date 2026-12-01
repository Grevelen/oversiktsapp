import type { Goal, GoalCategory, Icon, SortMode, Tab } from "./types";

export const TABS: { name: Tab; icon: Icon }[] = [
  { name: "Oversikt", icon: "home-outline" },
  { name: "Budsjett", icon: "document-text-outline" },
  { name: "Forsikringer", icon: "shield-checkmark-outline" },
  { name: "Abonnement", icon: "repeat-outline" },
  { name: "Sparing", icon: "flag-outline" },
];

export const GOAL_CATEGORIES: GoalCategory[] = [
  "Sparemål",
  "Buffer",
  "Sparekonto",
  "Fond",
  "Aksjer",
  "Pensjon",
];

export const GOAL_SUGGESTIONS: Record<GoalCategory, string[]> = {
  Sparemål: [
    "Egenkapital bolig",
    "Ferietur",
    "Bil",
    "Oppussing",
    "Barnesparing",
    "Bryllup",
  ],
  Buffer: ["Bufferkonto", "Felles buffer", "Vedlikeholdsbuffer"],
  Sparekonto: [
    "BSU",
    "Høyrentekonto",
    "Fastrenteinnskudd",
    "Barnesparing",
    "Skattesparing",
  ],
  Fond: [
    "Globalt indeksfond",
    "Aksjesparekonto (ASK)",
    "Aksjefond",
    "Kombinasjonsfond",
    "Rentefond",
    "Barnesparing i fond",
  ],
  Aksjer: ["Enkeltaksjer", "Aksjesparekonto (ASK)", "ETF", "Utbytteaksjer"],
  Pensjon: ["IPS", "Privat pensjonssparing", "Egen pensjonskonto (EPK)"],
};

export const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: "cost-desc", label: "Kostnad: høy–lav" },
  { value: "cost-asc", label: "Kostnad: lav–høy" },
  { value: "category-asc", label: "Kategori: A–Å" },
  { value: "category-desc", label: "Kategori: Å–A" },
  { value: "person-asc", label: "Person: A–Å" },
  { value: "custom", label: "Egen rekkefølge" },
];

export const INCOME_TYPES: [string, string[]][] = [
  [
    "Arbeid",
    [
      "Lønn",
      "Overtid / tillegg",
      "Feriepenger",
      "Bonus",
      "Honorar",
      "Kjøregodtgjørelse / utlegg",
    ],
  ],
  [
    "Bedrift og næring",
    ["Salgsinntekt", "Fakturert oppdrag", "Næringsinntekt", "Tilskudd / støtte"],
  ],
  [
    "Trygd og pensjon",
    [
      "Sykepenger",
      "AAP / arbeidsavklaring",
      "Uføretrygd",
      "Dagpenger",
      "Alderspensjon",
      "AFP / tjenestepensjon",
      "Bostøtte",
      "NAV / annen stønad",
    ],
  ],
  [
    "Familie og studier",
    [
      "Barnetrygd",
      "Foreldrepenger",
      "Barnebidrag",
      "Kontantstøtte",
      "Stipend",
      "Studielån",
    ],
  ],
  [
    "Kapital og eiendom",
    ["Leieinntekt", "Renteinntekt", "Utbytte", "Aksje- / fondssalg"],
  ],
  ["Annet", ["Skattepenger", "Salg / småjobber", "Gave / arv", "Annen inntekt"]],
];

export const INSURANCE_TYPES: string[] = [
  "Innboforsikring",
  "Husforsikring",
  "Bilforsikring",
  "Reiseforsikring",
  "Barneforsikring",
  "Uføreforsikring",
  "Livsforsikring",
  "Helseforsikring",
  "Ulykkesforsikring",
  "Kritisk sykdom",
  "Dyreforsikring",
  "Hytteforsikring",
  "Båtforsikring",
  "MC / moped",
  "Verdisakforsikring",
  "Annen forsikring",
];

export const EXPENSE_TYPES: [string, string[]][] = [
  [
    "Bolig",
    [
      "Boliglån",
      "Husleie",
      "Felleskostnader",
      "Strøm / nettleie",
      "Kommunale avgifter",
      "Eiendomsskatt",
      "Vedlikehold / oppussing",
    ],
  ],
  ["Forsikringer", INSURANCE_TYPES],
  ["Abonnement", []],
  [
    "Mat og husholdning",
    [
      "Mat og dagligvarer",
      "Husholdningsartikler",
      "Restaurant / kafé",
      "Møbler og utstyr",
    ],
  ],
  [
    "Barn",
    [
      "Barnehage / SFO",
      "Barneklær og utstyr",
      "Fritidsaktiviteter",
      "Barnebidrag",
    ],
  ],
  [
    "Transport",
    [
      "Billån",
      "Drivstoff / lading",
      "Bom / parkering",
      "Bilhold / verksted",
      "Kollektivtransport",
      "Taxi / bildeling",
    ],
  ],
  [
    "Helse og personlig",
    [
      "Lege / tannlege",
      "Apotek / medisiner",
      "Briller / optiker",
      "Personlig pleie / frisør",
      "Klær og sko",
    ],
  ],
  [
    "Fritid og reise",
    [
      "Ferie og reise",
      "Fritid og hobby",
      "Kultur og uteliv",
      "Hotell / overnatting",
    ],
  ],
  ["Gjeld", ["Studielån", "Forbrukslån", "Kredittkortgjeld", "Annen gjeld"]],
  [
    "Annet",
    [
      "Kjæledyr",
      "Gaver og veldedighet",
      "Skatt / forskuddsskatt",
      "Uforutsette utgifter",
      "Annen utgift",
    ],
  ],
];

export const INSURANCE_PROVIDERS: string[] = [
  "Gjensidige",
  "If",
  "Fremtind",
  "Tryg",
  "SpareBank 1",
  "DNB",
  "Storebrand",
  "Frende",
  "KLP",
  "Agria",
  "JBF",
  "Landkreditt",
  "WaterCircles",
  "LOfavør",
  "Annet selskap",
];

export const SUBSCRIPTION_TYPES: [string, string[]][] = [
  [
    "TV og strømming",
    [
      "Netflix",
      "TV 2 Play",
      "Disney+",
      "Viaplay",
      "HBO Max",
      "Prime Video",
      "Apple TV+",
      "SkyShowtime",
      "Strim",
      "YouTube Premium",
      "Annen strømmetjeneste",
    ],
  ],
  [
    "Lyd og musikk",
    [
      "Spotify",
      "Apple Music",
      "YouTube Music",
      "Tidal",
      "Storytel",
      "Fabel",
      "BookBeat",
      "Podme",
      "Audible",
      "Annen lydtjeneste",
    ],
  ],
  [
    "Mobil",
    [
      "Telenor",
      "Telia",
      "Ice",
      "Talkmore",
      "OneCall",
      "Chilimobil",
      "Happybytes",
      "PlussMobil",
      "Annet mobilabonnement",
    ],
  ],
  [
    "Internett",
    [
      "Altibox",
      "Telenor bredbånd",
      "Telia bredbånd",
      "GlobalConnect",
      "NextGenTel",
      "Allente",
      "Annet internettabonnement",
    ],
  ],
  [
    "Avis og magasin",
    [
      "VG+",
      "Aftenposten",
      "DN",
      "Dagbladet Pluss",
      "E24",
      "Schibsted Full tilgang",
      "Amedia (+Alt)",
      "Morgenbladet",
      "Lokalavis",
      "Annet nyhetsabonnement",
    ],
  ],
  [
    "Sky, KI og apper",
    [
      "iCloud+",
      "Google One",
      "Microsoft 365",
      "ChatGPT Plus",
      "Claude Pro",
      "Adobe",
      "Dropbox",
      "1Password",
      "VPN",
      "App-abonnement",
      "Annen programvare",
    ],
  ],
  [
    "Trening",
    [
      "SATS",
      "EVO",
      "Fresh Fitness",
      "Feel24",
      "Friskis&Svettis",
      "Treningssenter",
      "Treningsapp",
      "Annet treningsabonnement",
    ],
  ],
  [
    "Medlemskap",
    [
      "Fagforening",
      "OBOS",
      "DNT",
      "NAF",
      "Fadder / fast giver",
      "Bankpakke",
      "Annet medlemskap",
    ],
  ],
  [
    "Gaming",
    [
      "PlayStation Plus",
      "Xbox Game Pass",
      "Nintendo Switch Online",
      "EA Play",
      "Discord Nitro",
      "Annet gamingabonnement",
    ],
  ],
  [
    "Hverdag og bil",
    [
      "Boligalarm",
      "Matkasse",
      "Linseabonnement",
      "Bilvask-abonnement",
      "Ladeabonnement",
      "Annet hverdagsabonnement",
    ],
  ],
  ["Annet", ["Annet abonnement"]],
];

export const insIcon = (value: string): Icon => {
  const x = value.toLowerCase();
  if (x.includes("bil") || x.includes("car")) return "car-sport-outline";
  if (x.includes("mc") || x.includes("moped") || x.includes("motorcycle")) {
    return "speedometer-outline";
  }
  if (x.includes("båt") || x.includes("bat") || x.includes("boat")) {
    return "boat-outline";
  }
  if (x.includes("reise") || x.includes("travel")) return "airplane-outline";
  if (x.includes("liv") || x.includes("life")) return "heart-outline";
  if (x.includes("ufør") || x.includes("ufor") || x.includes("disability")) {
    return "medkit-outline";
  }
  if (x.includes("kritisk") || x.includes("sykdom") || x.includes("illness")) {
    return "pulse-outline";
  }
  if (
    x.includes("helse") ||
    x.includes("ulykke") ||
    x.includes("health") ||
    x.includes("accident")
  ) {
    return "medical-outline";
  }
  if (x.includes("dyr") || x.includes("pet")) return "paw-outline";
  if (x.includes("barn") || x.includes("child")) return "people-outline";
  if (x.includes("verdi") || x.includes("valuables")) return "diamond-outline";
  if (x.includes("hytte") || x.includes("cabin")) return "bonfire-outline";
  if (x.includes("innbo") || x.includes("contents")) return "cube-outline";
  if (x.includes("hus") || x.includes("home")) return "home-outline";
  return "shield-outline";
};

export const subIcon = (value: string, category?: string): Icon => {
  if (category && category !== "Annet") {
    const knownGroup = subscriptionGroupIcon(category);
    if (knownGroup !== "ellipsis-horizontal-outline") return knownGroup;
  }
  const x = `${category || ""} ${value}`.toLowerCase();
  if (
    x.includes("musikk") ||
    x.includes("music") ||
    x.includes("lyd") ||
    x.includes("spotify") ||
    x.includes("storytel") ||
    x.includes("fabel") ||
    x.includes("bookbeat") ||
    x.includes("podme") ||
    x.includes("audible")
  ) {
    return "headset-outline";
  }
  if (
    x.includes("internett") ||
    x.includes("internet") ||
    x.includes("bredbånd") ||
    x.includes("broadband") ||
    x.includes("fiber") ||
    x.includes("altibox")
  ) {
    return "wifi-outline";
  }
  if (x.includes("telefon") || x.includes("mobil") || x.includes("mobile")) {
    return "phone-portrait-outline";
  }
  if (
    x.includes("film") ||
    x.includes("tv") ||
    x.includes("strøm") ||
    x.includes("stream") ||
    x.includes("netflix") ||
    x.includes("disney") ||
    x.includes("viaplay") ||
    x.includes("hbo") ||
    x.includes("prime") ||
    x.includes("skyshowtime") ||
    x.includes("strim")
  ) {
    return "play-circle-outline";
  }
  if (
    x.includes("skylagring") ||
    x.includes("icloud") ||
    x.includes("dropbox") ||
    x.includes("onedrive") ||
    x.includes("google one") ||
    x.includes("cloud") ||
    x.includes("chatgpt") ||
    x.includes("claude") ||
    x.includes("1password") ||
    x.includes("vpn") ||
    x.includes("programvare") ||
    x.includes("software") ||
    x.includes("adobe")
  ) {
    return "cloud-outline";
  }
  if (
    x.includes("spill") ||
    x.includes("gaming") ||
    x.includes("playstation") ||
    x.includes("xbox") ||
    x.includes("nintendo") ||
    x.includes("discord")
  ) {
    return "game-controller-outline";
  }
  if (
    x.includes("avis") ||
    x.includes("nyhet") ||
    x.includes("news") ||
    x.includes("magasin") ||
    x.includes("schibsted") ||
    x.includes("amedia")
  ) {
    return "newspaper-outline";
  }
  if (
    x.includes("trening") ||
    x.includes("fitness") ||
    x.includes("gym") ||
    x.includes("sats") ||
    x.includes("evo") ||
    x.includes("feel24")
  ) {
    return "fitness-outline";
  }
  if (
    x.includes("medlemskap") ||
    x.includes("membership") ||
    x.includes("fagforening") ||
    x.includes("obos") ||
    x.includes("dnt") ||
    x.includes("naf") ||
    x.includes("fadder")
  ) {
    return "ribbon-outline";
  }
  if (
    x.includes("alarm") ||
    x.includes("matkasse") ||
    x.includes("linse") ||
    x.includes("bilvask") ||
    x.includes("lade")
  ) {
    return "bag-handle-outline";
  }
  if (x.includes("egne") || x.includes("custom")) return "bookmark-outline";
  return "repeat-outline";
};

export const goalIcon = (goal: Goal): Icon => {
  if (goal.category === "Fond") return "pie-chart-outline";
  if (goal.category === "Aksjer") return "trending-up-outline";
  if (goal.category === "Pensjon") return "hourglass-outline";
  if (goal.category === "Buffer") return "wallet-outline";
  if (
    /\b(ferie|ferietur|reise|tur|vacation|trip|travel|holiday)\b/i.test(
      goal.name,
    )
  ) {
    return "airplane-outline";
  }
  if (
    /\b(bolig|bsu|egenkapital|oppussing|home|house|renovation)\b/i.test(
      goal.name,
    )
  ) {
    return "home-outline";
  }
  if (/\b(bil|car)\b/i.test(goal.name)) return "car-outline";
  if (/\b(barn|barnesparing|child|children)\b/i.test(goal.name)) {
    return "people-outline";
  }
  if (/\b(bryllup|wedding)\b/i.test(goal.name)) return "heart-outline";
  if (goal.category === "Sparekonto") return "business-outline";
  return "flag-outline";
};

export const incomeIcon = (category: string): Icon => {
  for (const [group, items] of INCOME_TYPES) {
    if (
      group === category ||
      items.some((item) => item.toLowerCase() === category.toLowerCase())
    ) {
      return incomeGroupIcon(group);
    }
  }
  const lower = category.toLowerCase();
  if (lower === "pensjon" || lower === "nav / trygd" || lower === "trygd") {
    return "umbrella-outline";
  }
  if (lower === "studier") return "people-outline";
  if (lower === "kjøregodtgjørelse") return "briefcase-outline";
  return "cash-outline";
};

export const incomeGroupIcon = (group: string): Icon => {
  switch (group) {
    case "Egne":
      return "bookmark-outline";
    case "Arbeid":
      return "briefcase-outline";
    case "Bedrift og næring":
      return "storefront-outline";
    case "Trygd og pensjon":
    case "Trygd":
      return "umbrella-outline";
    case "Familie og studier":
      return "people-outline";
    case "Studier":
      return "school-outline";
    case "Kapital og eiendom":
      return "trending-up-outline";
    default:
      return "ellipsis-horizontal-outline";
  }
};

export const expenseGroupIcon = (group: string): Icon => {
  switch (group) {
    case "Egne":
      return "bookmark-outline";
    case "Bolig":
      return "home-outline";
    case "Forsikringer":
      return "shield-checkmark-outline";
    case "Abonnement":
      return "repeat-outline";
    case "Mat og husholdning":
      return "basket-outline";
    case "Barn":
      return "people-outline";
    case "Transport":
      return "car-outline";
    case "Helse og personlig":
    case "Helse og fritid":
      return "heart-outline";
    case "Fritid og reise":
      return "airplane-outline";
    case "Gjeld":
      return "card-outline";
    default:
      return "ellipsis-horizontal-outline";
  }
};

export const subscriptionGroupIcon = (group: string): Icon => {
  switch (group) {
    case "Egne":
      return "bookmark-outline";
    case "TV og strømming":
    case "TV / streaming":
      return "play-circle-outline";
    case "Lyd og musikk":
    case "Musikk":
      return "headset-outline";
    case "Mobil":
      return "phone-portrait-outline";
    case "Internett":
      return "wifi-outline";
    case "Avis og magasin":
    case "Avis / nyheter":
      return "newspaper-outline";
    case "Sky, KI og apper":
    case "Skylagring":
      return "cloud-outline";
    case "Programvare":
      return "apps-outline";
    case "Trening":
      return "fitness-outline";
    case "Medlemskap":
      return "ribbon-outline";
    case "Gaming":
      return "game-controller-outline";
    case "Hverdag og bil":
      return "bag-handle-outline";
    default:
      return "ellipsis-horizontal-outline";
  }
};
