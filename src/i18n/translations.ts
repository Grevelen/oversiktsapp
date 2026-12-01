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
  Sparekonto: "Savings account",
  Fond: "Funds",
  Aksjer: "Stocks",
  Pensjon: "Pension",
};

const CATEGORY_EN: Record<string, string> = {
  // Budget expense groups (current + legacy)
  Bolig: "Housing",
  Forsikringer: "Insurance",
  Abonnement: "Subscriptions",
  "Mat og husholdning": "Food & household",
  Barn: "Children",
  Transport: "Transport",
  "Helse og personlig": "Health & personal",
  "Fritid og reise": "Leisure & travel",
  "Helse og fritid": "Health & leisure",
  Gjeld: "Debt",
  Annet: "Other",

  // Income groups (current + legacy)
  Arbeid: "Work",
  "Bedrift og næring": "Business",
  "Trygd og pensjon": "Benefits & pension",
  "Familie og studier": "Family & education",
  Trygd: "Benefits",
  Studier: "Education",
  "Kapital og eiendom": "Capital & property",

  // Common labels & placeholders
  Felles: "Shared",
  Egne: "Custom",
  Inntekt: "Income",
  Utgift: "Expense",
  Forsikring: "Insurance",
  "Annen inntekt": "Other income",
  "Annen utgift": "Other expense",
  "Annen gjeld": "Other debt",
  "Annen forsikring": "Other insurance",
  "Annet abonnement": "Other subscription",
  "Annen strømmetjeneste": "Other streaming service",
  "Annen lydtjeneste": "Other audio service",
  "Annen musikktjeneste": "Other music service",
  "Annet mobilabonnement": "Other mobile plan",
  "Annet internettabonnement": "Other internet plan",
  "Annen programvare": "Other software",
  "Annet gamingabonnement": "Other gaming subscription",
  "Annet nyhetsabonnement": "Other news subscription",
  "Annen skylagring": "Other cloud storage",
  "Annet treningsabonnement": "Other fitness subscription",
  "Annet medlemskap": "Other membership",
  "Annet hverdagsabonnement": "Other everyday subscription",

  // Income items
  Lønn: "Salary",
  "Overtid / tillegg": "Overtime / allowances",
  Feriepenger: "Holiday pay",
  Bonus: "Bonus",
  Honorar: "Fees / honorarium",
  Kjøregodtgjørelse: "Mileage allowance",
  "Kjøregodtgjørelse / utlegg": "Mileage / expenses",
  Salgsinntekt: "Sales revenue",
  "Fakturert oppdrag": "Invoiced work",
  Næringsinntekt: "Business income",
  "Tilskudd / støtte": "Grants / subsidies",
  Sykepenger: "Sick pay",
  "AAP / arbeidsavklaring": "Work assessment (AAP)",
  Uføretrygd: "Disability benefit",
  Dagpenger: "Unemployment benefit",
  Alderspensjon: "Retirement pension",
  "AFP / tjenestepensjon": "AFP / occupational pension",
  Pensjon: "Pension",
  Bostøtte: "Housing allowance",
  "NAV / annen stønad": "Other NAV benefit",
  "NAV / trygd": "Public benefit",
  Barnetrygd: "Child benefit",
  Foreldrepenger: "Parental benefit",
  Barnebidrag: "Child support",
  Kontantstøtte: "Cash-for-care benefit",
  Stipend: "Grant",
  Studielån: "Student loan",
  "Stipend og lån": "Grant & loan",
  Leieinntekt: "Rental income",
  Renteinntekt: "Interest income",
  Utbytte: "Dividends",
  "Utbytte / renter": "Dividends / interest",
  "Aksje- / fondssalg": "Stock / fund sale",
  Skattepenger: "Tax refund",
  "Salg / småjobber": "Sales / side gigs",
  "Gave / arv": "Gift / inheritance",

  // Expense items
  Boliglån: "Mortgage",
  Husleie: "Rent",
  Felleskostnader: "HOA / shared fees",
  Strøm: "Electricity",
  "Strøm / nettleie": "Electricity & grid fee",
  "Kommunale avgifter": "Municipal fees",
  Eiendomsskatt: "Property tax",
  Vedlikehold: "Maintenance",
  "Vedlikehold / oppussing": "Maintenance & renovation",
  "Internett / TV": "Internet / TV",
  Dagligvarer: "Groceries",
  "Mat og dagligvarer": "Food & groceries",
  Husholdningsartikler: "Household supplies",
  "Restaurant / kafé": "Dining out / café",
  "Spise ute / kafé": "Dining out / café",
  "Restaurant / takeaway": "Restaurant / takeaway",
  "Møbler og utstyr": "Furniture & equipment",
  Barnehage: "Daycare",
  "Barnehage / SFO": "Daycare / after-school",
  "SFO / AKS": "After-school care",
  "Barneklær og utstyr": "Kids' clothing & gear",
  "Klær og utstyr": "Clothing & gear",
  Fritidsaktiviteter: "Activities",
  Billån: "Car loan",
  Drivstoff: "Fuel",
  "Drivstoff / lading": "Fuel / EV charging",
  "Lading elbil": "EV charging",
  Bompenger: "Tolls",
  "Bom / parkering": "Tolls / parking",
  Parkering: "Parking",
  "Bilhold / verksted": "Car service & maintenance",
  Kollektivtransport: "Public transit",
  "Taxi / bildeling": "Taxi / car sharing",
  "Taxi / reiseutlegg": "Taxi / travel",
  "Lege / tannlege": "Doctor / dentist",
  "Apotek / medisiner": "Pharmacy / medication",
  "Medisiner / behandling": "Medication / treatment",
  "Briller / optiker": "Glasses / optician",
  "Personlig pleie / frisør": "Personal care / hairdresser",
  "Klær og sko": "Clothing & shoes",
  "Ferie og reise": "Vacation & travel",
  Ferie: "Vacation",
  "Fritid og hobby": "Leisure & hobbies",
  "Fritid / hobby": "Hobbies",
  "Kultur og uteliv": "Culture & nightlife",
  "Hotell / overnatting": "Hotel / lodging",
  Forbrukslån: "Personal loan",
  Kredittkortgjeld: "Credit card debt",
  Kredittkort: "Credit card",
  "Kredittkort / lån": "Credit card / loans",
  Kjæledyr: "Pets",
  Gaver: "Gifts",
  "Gaver og veldedighet": "Gifts & charity",
  "Skatt / forskuddsskatt": "Taxes / advance tax",
  "Uforutsette utgifter": "Unexpected expenses",

  // Insurance types
  Innboforsikring: "Contents insurance",
  Husforsikring: "Home insurance",
  Bilforsikring: "Car insurance",
  Reiseforsikring: "Travel insurance",
  Barneforsikring: "Child insurance",
  Uføreforsikring: "Disability insurance",
  Livsforsikring: "Life insurance",
  Helseforsikring: "Health insurance",
  Ulykkesforsikring: "Accident insurance",
  "Kritisk sykdom": "Critical illness",
  Dyreforsikring: "Pet insurance",
  Hytteforsikring: "Cabin insurance",
  Båtforsikring: "Boat insurance",
  "MC / moped": "Motorcycle / moped",
  Verdisakforsikring: "Valuables insurance",

  // Subscription groups & generic entries
  "TV og strømming": "TV & streaming",
  "TV / streaming": "TV / streaming",
  Strømming: "Streaming",
  "Lyd og musikk": "Audio & music",
  Musikk: "Music",
  Mobil: "Mobile",
  Internett: "Internet",
  "Telenor bredbånd": "Telenor broadband",
  "Telia bredbånd": "Telia broadband",
  "Avis og magasin": "News & magazines",
  "Avis / nyheter": "Newspaper / news",
  Nyheter: "News",
  Lokalavis: "Local newspaper",
  "Sky, KI og apper": "Cloud, AI & apps",
  Programvare: "Software",
  Skylagring: "Cloud storage",
  "App-abonnement": "App subscription",
  Trening: "Fitness",
  Treningssenter: "Gym",
  Treningsapp: "Fitness app",
  Medlemskap: "Memberships",
  Fagforening: "Union membership",
  "Fadder / fast giver": "Charity / donation",
  Bankpakke: "Bank package",
  Gaming: "Gaming",
  "Hverdag og bil": "Everyday & car",
  Boligalarm: "Home alarm",
  Matkasse: "Meal kit",
  Linseabonnement: "Contact lens plan",
  "Bilvask-abonnement": "Car wash plan",
  Ladeabonnement: "EV charging plan",

  // Savings categories & suggestions
  Sparemål: "Savings goal",
  Buffer: "Emergency fund",
  Sparekonto: "Savings account",
  Fond: "Funds",
  Aksjer: "Stocks",
  "Egenkapital bolig": "Home down payment",
  Ferietur: "Vacation",
  Bil: "Car",
  Oppussing: "Home renovation",
  Barnesparing: "Children's savings",
  Bryllup: "Wedding",
  Bufferkonto: "Emergency fund",
  "Felles buffer": "Shared emergency fund",
  Vedlikeholdsbuffer: "Maintenance fund",
  BSU: "BSU (Home savings)",
  Høyrentekonto: "High-yield savings account",
  Fastrenteinnskudd: "Fixed-rate deposit",
  Skattesparing: "Tax savings",
  "Globalt indeksfond": "Global index fund",
  "Aksjesparekonto (ASK)": "Equity savings account (ASK)",
  Aksjefond: "Equity fund",
  Kombinasjonsfond: "Balanced fund",
  Rentefond: "Bond fund",
  "Barnesparing i fond": "Children's fund savings",
  Enkeltaksjer: "Individual stocks",
  ETF: "ETF",
  Utbytteaksjer: "Dividend stocks",
  IPS: "IPS (Individual pension)",
  "Privat pensjonssparing": "Private pension savings",
  "Egen pensjonskonto (EPK)": "Own pension account (EPK)",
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
    if (mode === "custom") return "Custom order";
    if (mode === "cost-desc")
      return kind === "amount" ? "Amount: high–low" : "Cost: high–low";
    if (mode === "cost-asc")
      return kind === "amount" ? "Amount: low–high" : "Cost: low–high";
    if (mode === "category-asc") return "Category: A–Z";
    if (mode === "category-desc") return "Category: Z–A";
    return "Person: A–Z";
  }
  if (mode === "custom") return "Egen rekkefølge";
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
