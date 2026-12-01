import type { AppLocale, BudgetType } from "../types";

export function getOversAiImportPrompt(
  locale: AppLocale = "nb",
  budgetType: BudgetType = "personal",
): string {
  const isBusiness = budgetType === "business";

  if (locale === "en") {
    if (isBusiness) {
      return [
        "I want to import my business budget into the Overs app.",
        "Analyze the attached screenshots / bank statements / overview and create a clean Excel file (.xlsx) or semicolon-separated CSV table with these exact columns:",
        "",
        "Type;Name;Category;Amount;Period;Note",
        "",
        "Rules:",
        "- Type must be one of: Income, Expense, Insurance, Subscription, Savings",
        "- Period must be one of: Month, Quarter, Year, One-time",
        "- Amount must be a positive number (no currency symbol)",
        "- Suggested categories:",
        "  * Income: Sales & invoicing, Grants & subsidies, Finance & capital, Other",
        "  * Expense: Payroll & staff, Premises & operations, Cost of goods & purchasing, IT & software, Marketing & sales, Accounting & advisory, Transport & travel, Taxes & duties, Debt, Other",
        "  * Insurance: use the insurance provider name if visible (e.g. Gjensidige, If, Tryg, Fremtind), otherwise leave blank",
        "  * Subscription: Accounting & finance, Office & collaboration, Cloud & IT, Sales & marketing, Mobile & internet, Other",
        "  * Savings: Savings goal, Buffer, Savings account, Funds, Stocks, Pension",
        "- Group repeated small operating purchases into one monthly estimate instead of listing every single transaction.",
        "- Exclude internal transfers between company accounts and do NOT include summary/total rows.",
        "- Output the result both as a downloadable Excel (.xlsx) file (if supported) and as a clean CSV code block I can copy directly.",
      ].join("\n");
    }

    return [
      "I want to import my budget into the Overs app.",
      "Analyze the attached screenshots / bank statements / overview and create a clean Excel file (.xlsx) or semicolon-separated CSV table with these exact columns:",
      "",
      "Type;Name;Category;Amount;Period;Note",
      "",
      "Rules:",
      "- Type must be one of: Income, Expense, Insurance, Subscription, Savings",
      "- Period must be one of: Month, Quarter, Year, One-time",
      "- Amount must be a positive number (no currency symbol)",
      "- Suggested categories:",
      "  * Income: Work, Business, Benefits & pension, Family & studies, Capital & property, Other",
      "  * Expense: Housing, Food & household, Children, Transport, Health & personal, Leisure & travel, Debt, Other",
      "  * Insurance: use the insurance provider name if visible (e.g. Gjensidige, If, Tryg, Fremtind), otherwise leave blank",
      "  * Subscription: TV & streaming, Audio & music, Mobile, Internet, News & magazines, Cloud, AI & apps, Fitness, Membership, Gaming, Everyday & car, Other",
      "  * Savings: Savings goal, Buffer, Savings account, Funds, Stocks, Pension",
      "- Group repeated small purchases (like groceries) into one monthly estimate instead of listing every single transaction.",
      "- Exclude internal transfers between my own accounts and do NOT include summary/total rows.",
      "- Output the result both as a downloadable Excel (.xlsx) file (if supported) and as a clean CSV code block I can copy directly.",
    ].join("\n");
  }

  if (isBusiness) {
    return [
      "Jeg skal importere bedriftsbudsjettet mitt inn i appen Overs.",
      "Analyser vedlagte skjermbilder / kontoutskrifter / oversikt og lag en ryddig Excel-fil (.xlsx) eller semikolon-separert CSV-tabell med nøyaktig disse kolonnene:",
      "",
      "Type;Navn;Kategori;Beløp;Periode;Notat",
      "",
      "Regler:",
      "- Type må være en av: Inntekt, Utgift, Forsikring, Abonnement, Sparing",
      "- Periode må være en av: Måned, Kvartal, År, Engangs",
      "- Beløp skal være et positivt tall (uten kr eller valutasymbol)",
      "- Bruk helst disse kategoriene:",
      "  * Inntekt: Salg og fakturering, Tilskudd og støtte, Finans og kapital, Annet",
      "  * Utgift: Lønn og personal, Lokaler og drift, Varekostnad og innkjøp, IT og programvare, Markedsføring og salg, Regnskap og rådgivning, Transport og reise, Skatt og avgifter, Gjeld, Annet",
      "  * Forsikring: skriv forsikringsselskap hvis synlig (f.eks. Gjensidige, If, Tryg, Fremtind), ellers la feltet stå tomt",
      "  * Abonnement: Regnskap og økonomi, Kontor og samhandling, Sky og IT, Salg og markedsføring, Mobil og internett, Annet",
      "  * Sparing: Sparemål, Buffer, Sparekonto, Fond, Aksjer, Pensjon",
      "- Slå sammen gjentatte småkjøp i samme kategori til ett estimert månedsbeløp i stedet for å liste hver enkelt transaksjon.",
      "- Utelat interne overføringer mellom egne bedriftskontoer, og IKKE ta med sum- eller totalrader.",
      "- Gi meg resultatet både som nedlastbar Excel-fil (.xlsx) hvis mulig, og som en ren CSV-kodeblokk jeg kan kopiere rett inn i appen.",
    ].join("\n");
  }

  return [
    "Jeg skal importere budsjettet mitt inn i appen Overs.",
    "Analyser vedlagte skjermbilder / kontoutskrifter / oversikt og lag en ryddig Excel-fil (.xlsx) eller semikolon-separert CSV-tabell med nøyaktig disse kolonnene:",
    "",
    "Type;Navn;Kategori;Beløp;Periode;Notat",
    "",
    "Regler:",
    "- Type må være en av: Inntekt, Utgift, Forsikring, Abonnement, Sparing",
    "- Periode må være en av: Måned, Kvartal, År, Engangs",
    "- Beløp skal være et positivt tall (uten kr eller valutasymbol)",
    "- Bruk helst disse kategoriene:",
    "  * Inntekt: Arbeid, Bedrift og næring, Trygd og pensjon, Familie og studier, Kapital og eiendom, Annet",
    "  * Utgift: Bolig, Mat og husholdning, Barn, Transport, Helse og personlig, Fritid og reise, Gjeld, Annet",
    "  * Forsikring: skriv forsikringsselskap hvis synlig (f.eks. Gjensidige, If, Tryg, Fremtind), ellers la feltet stå tomt",
    "  * Abonnement: TV og strømming, Lyd og musikk, Mobil, Internett, Avis og magasin, Sky, KI og apper, Trening, Medlemskap, Gaming, Hverdag og bil, Annet",
    "  * Sparing: Sparemål, Buffer, Sparekonto, Fond, Aksjer, Pensjon",
    "- Slå sammen gjentatte småkjøp i samme kategori (f.eks. matbutikker) til ett estimert månedsbeløp i stedet for å liste hvert enkelt kjøp.",
    "- Utelat interne overføringer mellom egne kontoer, og IKKE ta med sum- eller totalrader.",
    "- Gi meg resultatet både som nedlastbar Excel-fil (.xlsx) hvis mulig, og som en ren CSV-kodeblokk jeg kan kopiere rett inn i appen.",
  ].join("\n");
}

export function getOversExampleCsv(
  locale: AppLocale = "nb",
  budgetType: BudgetType = "personal",
): string {
  const isBusiness = budgetType === "business";

  if (locale === "en") {
    if (isBusiness) {
      return [
        "Type;Name;Category;Amount;Period;Note",
        "Income;Service revenue;Sales & invoicing;145000;Month;",
        "Expense;Employee salaries;Payroll & staff;68000;Month;",
        "Expense;Office rent;Premises & operations;18500;Month;",
        "Insurance;Liability insurance;Gjensidige;1450;Month;",
        "Subscription;Fiken;Accounting & finance;499;Month;",
        "Savings;Operating buffer;Buffer;10000;Month;",
      ].join("\n");
    }

    return [
      "Type;Name;Category;Amount;Period;Note",
      "Income;Salary;Work;42000;Month;",
      "Expense;Rent;Housing;13500;Month;",
      "Expense;Groceries;Food & household;5500;Month;",
      "Insurance;Home contents insurance;Gjensidige;290;Month;",
      "Subscription;Spotify;Audio & music;129;Month;",
      "Savings;Emergency buffer;Buffer;3000;Month;",
    ].join("\n");
  }

  if (isBusiness) {
    return [
      "Type;Navn;Kategori;Beløp;Periode;Notat",
      "Inntekt;Tjenestesalg;Salg og fakturering;145000;Måned;",
      "Utgift;Lønn til ansatte;Lønn og personal;68000;Måned;",
      "Utgift;Kontorleie;Lokaler og drift;18500;Måned;",
      "Forsikring;Ansvarsforsikring;Gjensidige;1450;Måned;",
      "Abonnement;Fiken;Regnskap og økonomi;499;Måned;",
      "Sparing;Driftsbuffer;Buffer;10000;Måned;",
    ].join("\n");
  }

  return [
    "Type;Navn;Kategori;Beløp;Periode;Notat",
    "Inntekt;Lønn;Arbeid;42000;Måned;",
    "Utgift;Husleie;Bolig;13500;Måned;",
    "Utgift;Mat og dagligvarer;Mat og husholdning;5500;Måned;",
    "Forsikring;Innboforsikring;Gjensidige;290;Måned;",
    "Abonnement;Spotify;Lyd og musikk;129;Måned;",
    "Sparing;Bufferkonto;Buffer;3000;Måned;",
  ].join("\n");
}
