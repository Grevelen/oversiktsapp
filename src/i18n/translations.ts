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
  Egne: "Custom",
  Inntekt: "Income",
  Utgift: "Expense",
  Forsikring: "Insurance",
  "Annen inntekt": "Other income",
  "Annen utgift": "Other expense",
  "Annen forsikring": "Other insurance",
  "Annet abonnement": "Other subscription",
  "Annen strømmetjeneste": "Other streaming service",
  "Annen musikktjeneste": "Other music service",
  "Annet mobilabonnement": "Other mobile plan",
  "Annet internettabonnement": "Other internet plan",
  "Annen programvare": "Other software",
  "Annet gamingabonnement": "Other gaming subscription",
  "Annet nyhetsabonnement": "Other news subscription",
  "Annen skylagring": "Other cloud storage",
  "Annet treningsabonnement": "Other fitness subscription",
  Lønn: "Salary",
  "Overtid / tillegg": "Overtime / allowances",
  Bonus: "Bonus",
  Kjøregodtgjørelse: "Mileage allowance",
  Næringsinntekt: "Business income",
  Barnetrygd: "Child benefit",
  Kontantstøtte: "Cash-for-care benefit",
  Foreldrepenger: "Parental benefit",
  Barnebidrag: "Child support",
  "NAV / trygd": "Public benefit",
  Sykepenger: "Sick pay",
  Dagpenger: "Unemployment benefit",
  Uføretrygd: "Disability benefit",
  Alderspensjon: "Retirement pension",
  Stipend: "Grant",
  "Stipend og lån": "Grant & loan",
  Leieinntekt: "Rental income",
  Renteinntekt: "Interest income",
  Utbytte: "Dividends",
  "Utbytte / renter": "Dividends / interest",
  Boliglån: "Mortgage",
  Husleie: "Rent",
  Felleskostnader: "HOA / shared fees",
  Strøm: "Electricity",
  "Kommunale avgifter": "Municipal fees",
  "Internett / TV": "Internet / TV",
  Vedlikehold: "Maintenance",
  Dagligvarer: "Groceries",
  "Mat og dagligvarer": "Food & groceries",
  "Spise ute / kafé": "Dining out / café",
  "Restaurant / takeaway": "Restaurant / takeaway",
  Husholdningsartikler: "Household supplies",
  Barnehage: "Daycare",
  "Barnehage / SFO": "Daycare / after-school",
  "SFO / AKS": "After-school care",
  "Fritidsaktiviteter": "Activities",
  "Klær og utstyr": "Clothing & gear",
  "Klær og sko": "Clothing & shoes",
  Drivstoff: "Fuel",
  "Drivstoff / lading": "Fuel / EV charging",
  "Lading elbil": "EV charging",
  Bompenger: "Tolls",
  "Bom / parkering": "Tolls / parking",
  Kollektivtransport: "Public transit",
  "Parkering": "Parking",
  "Taxi / reiseutlegg": "Taxi / travel",
  Billån: "Car loan",
  Studielån: "Student loan",
  Forbrukslån: "Personal loan",
  Kredittkort: "Credit card",
  "Kredittkort / lån": "Credit card / loans",
  Treningssenter: "Gym",
  Treningsapp: "Fitness app",
  Lokalavis: "Local newspaper",
  "Lege / tannlege": "Doctor / dentist",
  "Medisiner / behandling": "Medication / treatment",
  "Fritid / hobby": "Hobbies",
  "Hotell / overnatting": "Hotel / lodging",
  Ferie: "Vacation",
  Gaver: "Gifts",
  Kjæledyr: "Pets",
  "Uforutsette utgifter": "Unexpected expenses",
  // Insurance / Subscription categories
  Bilforsikring: "Car insurance",
  Innboforsikring: "Contents insurance",
  Husforsikring: "Home insurance",
  Reiseforsikring: "Travel insurance",
  Livsforsikring: "Life insurance",
  Barneforsikring: "Child insurance",
  Helseforsikring: "Health insurance",
  Dyreforsikring: "Pet insurance",
  Ulykkesforsikring: "Accident insurance",
  Strømming: "Streaming",
  "TV / streaming": "TV / streaming",
  Musikk: "Music",
  Mobil: "Mobile",
  Internett: "Internet",
  Trening: "Fitness",
  Skylagring: "Cloud storage",
  Nyheter: "News",
  "Avis / nyheter": "Newspaper / news",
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
