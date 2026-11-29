import type { Goal, GoalCategory, Icon, SortMode, Tab } from "./types";

export const TABS: { name: Tab; icon: Icon }[] = [
  { name: "Oversikt", icon: "home-outline" },
  { name: "Budsjett", icon: "wallet-outline" },
  { name: "Forsikringer", icon: "shield-checkmark-outline" },
  { name: "Abonnement", icon: "repeat-outline" },
  { name: "Sparing", icon: "flag-outline" },
];

export const GOAL_CATEGORIES: GoalCategory[] = [
  "Sparemål",
  "Buffer",
  "Fond",
  "Aksjer",
  "Pensjon",
];

export const SORT_OPTIONS: { value: SortMode; label: string }[] = [
  { value: "cost-desc", label: "Kostnad: høy–lav" },
  { value: "cost-asc", label: "Kostnad: lav–høy" },
  { value: "category-asc", label: "Kategori: A–Å" },
  { value: "category-desc", label: "Kategori: Å–A" },
  { value: "person-asc", label: "Person: A–Å" },
];

export const INCOME_TYPES: [string, string[]][] = [
  [
    "Arbeid",
    [
      "Lønn",
      "Overtid / tillegg",
      "Bonus",
      "Kjøregodtgjørelse",
      "Næringsinntekt",
    ],
  ],
  [
    "Trygd",
    [
      "Barnetrygd",
      "Kontantstøtte",
      "Foreldrepenger",
      "Barnebidrag",
      "Sykepenger",
      "Dagpenger",
      "Pensjon",
      "NAV / trygd",
    ],
  ],
  ["Studier", ["Stipend", "Studielån"]],
  ["Kapital og eiendom", ["Leieinntekt", "Renteinntekt", "Utbytte"]],
  ["Annet", ["Annen inntekt"]],
];

export const EXPENSE_TYPES: [string, string[]][] = [
  ["Bolig", ["Boliglån", "Husleie", "Strøm", "Kommunale avgifter"]],
  [
    "Forsikringer",
    [
      "Husforsikring",
      "Innboforsikring",
      "Bilforsikring",
      "Reiseforsikring",
      "Livsforsikring",
      "Ulykkesforsikring",
      "Annen forsikring",
    ],
  ],
  [
    "Abonnement",
    [
      "Mobil",
      "Internett",
      "TV / streaming",
      "Musikk",
      "Skylagring",
      "Programvare",
      "Avis / nyheter",
      "Gaming",
      "Annet abonnement",
    ],
  ],
  ["Mat og husholdning", ["Mat og dagligvarer", "Husholdningsartikler"]],
  ["Barn", ["Barnehage / SFO", "Klær og utstyr", "Fritidsaktiviteter"]],
  [
    "Transport",
    [
      "Billån",
      "Drivstoff / lading",
      "Bom / parkering",
      "Kollektivtransport",
      "Taxi / reiseutlegg",
    ],
  ],
  ["Gjeld", ["Studielån", "Kredittkort / lån"]],
  [
    "Helse og fritid",
    [
      "Medisiner / behandling",
      "Trening",
      "Restaurant / takeaway",
      "Klær og sko",
      "Hotell / overnatting",
    ],
  ],
  ["Annet", ["Gaver", "Kjæledyr", "Uforutsette utgifter", "Annen utgift"]],
];

export const INSURANCE_TYPES: string[] = [
  "Husforsikring",
  "Innboforsikring",
  "Bilforsikring",
  "Reiseforsikring",
  "Livsforsikring",
  "Ulykkesforsikring",
  "Dyreforsikring",
  "Annen forsikring",
];

export const INSURANCE_PROVIDERS: string[] = [
  "DNB",
  "Gjensidige",
  "If",
  "Tryg",
  "Fremtind",
  "Frende",
  "Storebrand",
  "KLP",
  "Eika",
  "JBF",
  "WaterCircles",
  "Annet selskap",
];

export const SUBSCRIPTION_TYPES: [string, string[]][] = [
  [
    "TV / streaming",
    [
      "Netflix",
      "Max",
      "Disney+",
      "TV 2 Play",
      "Viaplay",
      "YouTube Premium",
      "Annen strømmetjeneste",
    ],
  ],
  [
    "Musikk",
    [
      "Spotify",
      "Apple Music",
      "YouTube Music",
      "Tidal",
      "Annen musikktjeneste",
    ],
  ],
  [
    "Mobil",
    [
      "Telenor",
      "Telia",
      "ice",
      "Talkmore",
      "OneCall",
      "Chilimobil",
      "Annet mobilabonnement",
    ],
  ],
  [
    "Internett",
    [
      "Telenor",
      "Telia",
      "Altibox",
      "NextGenTel",
      "GlobalConnect",
      "Annet internettabonnement",
    ],
  ],
  [
    "Programvare",
    ["Microsoft 365", "Adobe", "Google One", "Dropbox", "Annen programvare"],
  ],
  [
    "Gaming",
    [
      "PlayStation Plus",
      "Xbox Game Pass",
      "Nintendo Switch Online",
      "EA Play",
      "Annet gamingabonnement",
    ],
  ],
  [
    "Avis / nyheter",
    ["VG+", "Aftenposten", "DN", "Tønsbergs Blad", "Annet nyhetsabonnement"],
  ],
  [
    "Skylagring",
    ["iCloud+", "Google One", "Dropbox", "OneDrive", "Annen skylagring"],
  ],
  ["Trening", ["Treningssenter", "Treningsapp", "Annet treningsabonnement"]],
  ["Annet", ["Annet abonnement"]],
];

export const insIcon = (value: string): Icon => {
  const x = value.toLowerCase();
  if (x.includes("bil")) return "car-sport-outline";
  if (x.includes("reise")) return "airplane-outline";
  if (x.includes("liv")) return "heart-outline";
  if (x.includes("helse") || x.includes("ulykke")) return "medical-outline";
  if (x.includes("dyr")) return "paw-outline";
  if (x.includes("hus") || x.includes("innbo")) return "home-outline";
  return "shield-outline";
};

export const subIcon = (value: string): Icon => {
  const x = value.toLowerCase();
  if (x.includes("musikk")) return "headset-outline";
  if (x.includes("telefon") || x.includes("mobil"))
    return "phone-portrait-outline";
  if (x.includes("film") || x.includes("tv") || x.includes("strøm"))
    return "play-circle-outline";
  if (x.includes("sky")) return "cloud-outline";
  if (x.includes("spill") || x.includes("gaming"))
    return "game-controller-outline";
  if (x.includes("avis")) return "newspaper-outline";
  if (x.includes("internett")) return "wifi-outline";
  if (x.includes("trening")) return "fitness-outline";
  return "globe-outline";
};

export const goalIcon = (goal: Goal): Icon =>
  goal.category === "Fond" || goal.category === "Aksjer"
    ? "trending-up-outline"
    : goal.category === "Pensjon"
      ? "hourglass-outline"
      : goal.category === "Buffer"
        ? "wallet-outline"
        : goal.name.toLowerCase().includes("tur")
          ? "airplane-outline"
          : "flag-outline";

export const incomeGroupIcon = (group: string): Icon => {
  switch (group) {
    case "Egne":
      return "bookmark-outline";
    case "Arbeid":
      return "briefcase-outline";
    case "Trygd":
      return "umbrella-outline";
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
    case "Gjeld":
      return "card-outline";
    case "Helse og fritid":
      return "heart-outline";
    default:
      return "ellipsis-horizontal-outline";
  }
};

export const subscriptionGroupIcon = (group: string): Icon => {
  switch (group) {
    case "Egne":
      return "bookmark-outline";
    case "TV / streaming":
      return "play-circle-outline";
    case "Musikk":
      return "headset-outline";
    case "Mobil":
      return "phone-portrait-outline";
    case "Internett":
      return "wifi-outline";
    case "Programvare":
      return "apps-outline";
    case "Gaming":
      return "game-controller-outline";
    case "Avis / nyheter":
      return "newspaper-outline";
    case "Skylagring":
      return "cloud-outline";
    case "Trening":
      return "fitness-outline";
    default:
      return "ellipsis-horizontal-outline";
  }
};
