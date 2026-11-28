# Overs Finance

Overs er en personlig økonomiapp bygget med Expo og React Native. Appen samler budsjett, forsikringer, abonnement, sparing og økonomisk innsikt i én oversikt, med valgfri skylagring og gruppedeling via Supabase.

## Status
- Versjon `0.1.1` (TestFlight)
- Offline-first lokal lagring via `AsyncStorage`, med automatisk privat skysynk (`Min sky`) og grupper via Supabase + RLS.

## Arkitektur
```text
app/
  _layout.tsx                # Expo Router root layout
  index.tsx                  # Tynt hovedskall som kobler hooks, faner og modaler
src/
  domain/
    types.ts                 # Domenetyper (AppData, Insurance, Subscription, Goal, BudgetItem, Insight)
    formatters.ts            # Tall-, valuta-, dato- og periodeformatering (nb-NO)
    migrations.ts            # Skjemamigrering (DATA_VERSION) og sikker JSON-parsing
    budgetEngine.ts          # Budsjettmotor og spareprognoser
    insightsEngine.ts        # Samlet motor for økonomisk innsikt og prioritering
    catalogs.ts              # Norske kategorier, leverandører og ikonoppslag
  services/
    supabase.ts              # Supabase-klient med chunked SecureStore-lagring
    authService.ts           # Apple-innlogging, sesjon og kontosletting
    householdService.ts      # Privat sky, grupper, invitasjonskoder og Realtime
  hooks/
    useAppStorage.ts         # Lokal persistens med AsyncStorage
    useCloudSync.ts          # Serialisert skysynk-kø og konflikthåndtering
  theme/
    colors.ts                # Fargepalett
    styles.ts                # Felles StyleSheet
  components/
    Header.tsx, NavBar.tsx, Common.tsx, GestureBudgetLine.tsx
    AccountSheet.tsx, BudgetDetailModal.tsx, CloudStatusModal.tsx, IntroCelebrationModal.tsx
    forms/
      ItemFormModal.tsx, IncomeForm.tsx, ExpenseForm.tsx, InsuranceForm.tsx, SubscriptionForm.tsx, GoalForm.tsx
  screens/
    OverviewScreen.tsx, BudgetScreen.tsx, InsuranceScreen.tsx, SubscriptionsScreen.tsx, SavingsScreen.tsx
supabase/
  migrations/                # SQL-migreringer (RLS, RPC-er, kontosletting, rate-limiting)
tests/                       # Enhetstester for budsjettmotor, innsikt, migrering og formatering
```

## Lokal utvikling og verifisering
```powershell
npm install
npm run typecheck
npm test
npx expo start
```

## EAS
EAS-prosjektet er konfigurert som `@grevelen/overs`. Kjør nye migreringer i `supabase/migrations/` i Supabase SQL Editor før ny produksjonsrelease.
