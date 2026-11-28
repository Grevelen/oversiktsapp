import type { AppLocale, GoalCategory, SortMode, Tab } from "../domain/types";

const TAB_EN: Record<Tab, string> = {
  Oversikt: "Overview",
  Budsjett: "Budget",
  Forsikringer: "Insurance",
  Abonnement: "Subscriptions",
  Sparing: "Savings",
};

const GOAL_CATEGORY_EN: Record<GoalCategory, string> = {
  Sparemål: "Savings goal",
  Buffer: "Emergency fund",
  Fond: "Funds",
  Aksjer: "Stocks",
  Pensjon: "Pension",
};

const CATEGORY_EN: Record<string, string> = {
  // Budget expense groups
  Bolig: "Housing",
  Forsikringer: "Insurance",
  Abonnement: "Subscriptions",
  "Mat og husholdning": "Food & household",
  Barn: "Children",
  Transport: "Transport",
  Gjeld: "Debt",
  "Helse og fritid": "Health & leisure",
  Annet: "Other",
  // Income groups
  Arbeid: "Work",
  Trygd: "Benefits",
  Studier: "Education",
  "Kapital og eiendom": "Capital & property",
  // Common subcategories / names
  Felles: "Shared",
  Lønn: "Salary",
  "Overtid / tillegg": "Overtime / bonus",
  Bonus: "Bonus",
  Næringsinntekt: "Business income",
  Barnetrygd: "Child benefit",
  Sykepenger: "Sick pay",
  Dagpenger: "Unemployment benefit",
  Uføretrygd: "Disability benefit",
  Alderspensjon: "Retirement pension",
  "Stipend og lån": "Grant & loan",
  Leieinntekt: "Rental income",
  "Utbytte / renter": "Dividends / interest",
  Boliglån: "Mortgage",
  Husleie: "Rent",
  Felleskostnader: "HOA / shared fees",
  Strøm: "Electricity",
  "Kommunale avgifter": "Municipal fees",
  "Internett / TV": "Internet / TV",
  Vedlikehold: "Maintenance",
  Dagligvarer: "Groceries",
  "Spise ute / kafé": "Dining out / café",
  Husholdningsartikler: "Household supplies",
  Barnehage: "Daycare",
  "SFO / AKS": "After-school care",
  "Fritidsaktiviteter": "Activities",
  "Klær og utstyr": "Clothing & gear",
  Drivstoff: "Fuel",
  "Lading elbil": "EV charging",
  Bompenger: "Tolls",
  Kollektivtransport: "Public transit",
  "Parkering": "Parking",
  "Taxi / reiseutlegg": "Taxi / travel",
  Billån: "Car loan",
  Studielån: "Student loan",
  Forbrukslån: "Personal loan",
  Kredittkort: "Credit card",
  Treningssenter: "Gym",
  "Lege / tannlege": "Doctor / dentist",
  "Fritid / hobby": "Hobbies",
  Ferie: "Vacation",
  // Insurance / Subscription categories
  Bilforsikring: "Car insurance",
  Innboforsikring: "Contents insurance",
  Husforsikring: "Home insurance",
  Reiseforsikring: "Travel insurance",
  Livsforsikring: "Life insurance",
  Barneforsikring: "Child insurance",
  Helseforsikring: "Health insurance",
  Dyreforsikring: "Pet insurance",
  Strømming: "Streaming",
  Musikk: "Music",
  Mobil: "Mobile",
  Internett: "Internet",
  Trening: "Fitness",
  Skylagring: "Cloud storage",
  Nyheter: "News",
  Programvare: "Software",
  Gaming: "Gaming",
  Sparemål: "Savings goal",
  Buffer: "Emergency fund",
  Fond: "Funds",
  Aksjer: "Stocks",
  Pensjon: "Pension",
};

export function translateTab(tab: Tab, locale: AppLocale): string {
  return locale === "en" ? TAB_EN[tab] : tab;
}

export function translateGoalCategory(
  category: GoalCategory,
  locale: AppLocale,
): string {
  return locale === "en" ? GOAL_CATEGORY_EN[category] : category;
}

export function translateCategory(value: string, locale: AppLocale): string {
  if (locale !== "en") return value;
  return CATEGORY_EN[value] || value;
}

export function translateSortOption(
  mode: SortMode,
  locale: AppLocale,
  kind: "cost" | "amount" = "cost",
): string {
  if (locale === "en") {
    if (mode === "cost-desc")
      return kind === "amount" ? "Amount: high–low" : "Cost: high–low";
    if (mode === "cost-asc")
      return kind === "amount" ? "Amount: low–high" : "Cost: low–high";
    if (mode === "category-asc") return "Category: A–Z";
    if (mode === "category-desc") return "Category: Z–A";
    return "Person: A–Z";
  }
  if (mode === "cost-desc")
    return kind === "amount" ? "Beløp: høy–lav" : "Kostnad: høy–lav";
  if (mode === "cost-asc")
    return kind === "amount" ? "Beløp: lav–høy" : "Kostnad: lav–høy";
  if (mode === "category-asc") return "Kategori: A–Å";
  if (mode === "category-desc") return "Kategori: Å–A";
  return "Person: A–Å";
}

export function trText(locale: AppLocale, nb: string, en: string): string {
  return locale === "en" ? en : nb;
}
