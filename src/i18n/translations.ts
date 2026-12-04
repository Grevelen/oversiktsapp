import type {
  AppLocale,
  BudgetType,
  GoalCategory,
  SortMode,
  Tab,
} from "../domain/types";

const TAB_EN: Record<Tab, string> = {
  Oversikt: "Overview",
  Budsjett: "Budget",
  Resultat: "Result",
  Inntekter: "Revenue",
  Avtaler: "Agreements",
  Likviditet: "Liquidity",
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

const BUSINESS_GOAL_CATEGORY_NB: Record<GoalCategory, string> = {
  Buffer: "Driftsbuffer",
  Sparekonto: "Skatt og MVA",
  Sparemål: "Investering",
  Fond: "Plassering (fond)",
  Aksjer: "Utbytte og egenkapital",
  Pensjon: "OTP og pensjon",
};

const BUSINESS_GOAL_CATEGORY_EN: Record<GoalCategory, string> = {
  Buffer: "Operating reserve",
  Sparekonto: "Tax & VAT account",
  Sparemål: "Investment goal",
  Fond: "Surplus funds",
  Aksjer: "Dividends & equity",
  Pensjon: "Pension (OTP)",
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
  Mellomfinansiering: "Bridge loan",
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
  Enkeltaksje: "Individual stock",
  Enkeltaksjer: "Individual stocks",
  ETF: "ETF",
  Utbytteaksjer: "Dividend stocks",
  IPS: "IPS (Individual pension)",
  "Privat pensjonssparing": "Private pension savings",
  "Egen pensjonskonto (EPK)": "Own pension account (EPK)",

  // Business income groups & items
  "Salg og fakturering": "Sales & invoicing",
  Varesalg: "Product sales",
  Tjenestesalg: "Service revenue",
  Prosjektinntekter: "Project revenue",
  Abonnementsinntekter: "Subscription revenue",
  Konsulentinntekter: "Consulting revenue",
  "Tilskudd og støtte": "Grants & subsidies",
  "Offentlig tilskudd": "Public grant",
  "Støtte og refusjon": "Subsidies & refunds",
  "MVA-refusjon": "VAT refund",
  "Finans og kapital": "Finance & capital",
  Renteinntekter: "Interest income",
  Leieinntekter: "Rental income",
  "Annen driftsinntekt": "Other operating income",

  // Business insurance types
  Yrkesskadeforsikring: "Workers' compensation",
  Ansvarsforsikring: "Liability insurance",
  Bedriftsforsikring: "Business insurance",
  Styreansvarsforsikring: "Directors & officers insurance",
  Cyberforsikring: "Cyber insurance",
  Næringsbilforsikring: "Commercial vehicle insurance",
  Eiendelsforsikring: "Property & assets insurance",
  Avbruddsforsikring: "Business interruption insurance",
  "Reiseforsikring (ansatte)": "Employee travel insurance",
  Behandlingsforsikring: "Health treatment insurance",
  Personalforsikring: "Staff insurance",

  // Business subscription groups & items
  "Regnskap og økonomi": "Accounting & finance",
  "Vipps Bedrift": "Vipps Business",
  "Kontor og samhandling": "Office & collaboration",
  "Sky og IT": "Cloud & IT",
  "Domene og webhotell": "Domain & web hosting",
  "Salg og markedsføring": "Sales & marketing",
  "Mobil og internett": "Mobile & internet",
  Bedriftsmobil: "Business mobile",
  Bedriftsinternett: "Business internet",
  "Sentralbord / telefoni": "Phone system / switchboard",
  Bransjemedlemskap: "Industry membership",

  // Business expense groups & items
  "Lønn og personal": "Payroll & staff",
  "Lønn til ansatte": "Employee salaries",
  Arbeidsgiveravgift: "Employer payroll tax",
  "Tjenestepensjon (OTP)": "Occupational pension (OTP)",
  "Kurs og kompetanse": "Training & courses",
  Personalvelferd: "Staff welfare",
  "Lokaler og drift": "Premises & operations",
  Kontorleie: "Office rent",
  "Strøm og oppvarming": "Electricity & heating",
  Renhold: "Cleaning",
  "Vedlikehold lokaler": "Premises maintenance",
  Kontorrekvisita: "Office supplies",
  "Varekostnad og innkjøp": "Cost of goods & purchasing",
  Varekjøp: "Inventory & purchases",
  "Råvarer og materiell": "Raw materials & supplies",
  "Frakt og logistikk": "Shipping & logistics",
  Underleverandører: "Subcontractors",
  "IT og programvare": "IT & software",
  "Programvare og lisenser": "Software & licenses",
  "IT-utstyr": "IT equipment",
  "Nettside og domene": "Website & domain",
  "IT-drift og support": "IT operations & support",
  "Markedsføring og salg": "Marketing & sales",
  Annonsering: "Advertising",
  Markedsføring: "Marketing",
  "Messer og arrangement": "Events & trade shows",
  "Kundemøter og representasjon": "Client meetings & entertainment",
  "Regnskap og rådgivning": "Accounting & advisory",
  Regnskapsfører: "Accountant",
  Revisor: "Auditor",
  "Advokat og juridisk": "Legal services",
  Konsulenttjenester: "Consulting services",
  "Transport og reise": "Transport & travel",
  "Firmabil / leasing": "Company car / leasing",
  "Drivstoff og lading": "Fuel & EV charging",
  "Bompenger og parkering": "Tolls & parking",
  Tjenestereiser: "Business travel",
  "Hotell og diett": "Hotel & per diem",
  "Skatt og avgifter": "Taxes & duties",
  "MVA-oppgjør": "VAT settlement",
  Forskuddsskatt: "Advance tax",
  Skattetrekk: "Withholding tax",
  "Offentlige avgifter": "Public fees & duties",
  Bedriftslån: "Business loan",
  Kassekreditt: "Credit line",
  Leasing: "Leasing",
  "Renter og gebyrer": "Interest & fees",
  Bankgebyrer: "Bank fees",
  "Inventar og utstyr": "Fixtures & equipment",
  "Annen driftskostnad": "Other operating expense",

  // Business goal suggestions
  Driftsbuffer: "Operating buffer",
  Likviditetsreserve: "Liquidity reserve",
  "Uforutsette kostnader": "Unexpected costs",
  Skattetrekkskonto: "Tax withholding account",
  "MVA-konto": "VAT account",
  Feriepengekonto: "Holiday pay account",
  Bedriftskonto: "Business savings account",
  "Nytt utstyr": "New equipment",
  Kontoroppgradering: "Office upgrade",
  "Vekst og lansering": "Growth & launch",
  Utbytteavsetning: "Dividend reserve",
  "Overskuddslikviditet (fond)": "Surplus liquidity (funds)",
  "Langsiktig kapitalfond": "Long-term capital fund",
  "Aksjeinvestering (holding)": "Equity investment (holding)",
  "Finansielle plasseringer": "Financial investments",
  "Pensjonsavsetning eier": "Owner pension reserve",
};

export function translateTab(tab: Tab, locale: AppLocale): string {
  return locale === "en" ? TAB_EN[tab] : tab;
}

export function translateGoalCategory(
  category: GoalCategory,
  locale: AppLocale,
  budgetType: BudgetType = "personal",
): string {
  if (budgetType === "business") {
    return locale === "en"
      ? BUSINESS_GOAL_CATEGORY_EN[category] || category
      : BUSINESS_GOAL_CATEGORY_NB[category] || category;
  }
  return locale === "en" ? GOAL_CATEGORY_EN[category] || category : category;
}

export function translateCategory(value: string, locale: AppLocale): string {
  if (locale !== "en") return value;
  return CATEGORY_EN[value] || value;
}

export function translateSortOption(
  mode: SortMode,
  locale: AppLocale,
  kind: "cost" | "amount" = "cost",
  budgetType: BudgetType = "personal",
): string {
  const isBiz = budgetType === "business";
  if (locale === "en") {
    if (mode === "custom") return "Custom order";
    if (mode === "cost-desc")
      return kind === "amount" ? "Amount: high–low" : "Cost: high–low";
    if (mode === "cost-asc")
      return kind === "amount" ? "Amount: low–high" : "Cost: low–high";
    if (mode === "category-asc") return "Category: A–Z";
    if (mode === "category-desc") return "Category: Z–A";
    return isBiz ? "Dept / person: A–Z" : "Person: A–Z";
  }
  if (mode === "custom") return "Egen rekkefølge";
  if (mode === "cost-desc")
    return kind === "amount" ? "Beløp: høy–lav" : "Kostnad: høy–lav";
  if (mode === "cost-asc")
    return kind === "amount" ? "Beløp: lav–høy" : "Kostnad: lav–høy";
  if (mode === "category-asc") return "Kategori: A–Å";
  if (mode === "category-desc") return "Kategori: Å–A";
  return isBiz ? "Avdeling / person: A–Å" : "Person: A–Å";
}

export function trText(locale: AppLocale, nb: string, en: string): string {
  return locale === "en" ? en : nb;
}
