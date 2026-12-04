# AGENTS.md — Overs

Compact project guide loaded automatically in every new chat. For current launch phase, pending tasks and shipped milestones, read `docs/STATUS.md` when needed.

## Project Overview
- **App:** **Overs** — personal, family & multi-budget finance app (iOS-first via Expo / TestFlight, App Store ID `6829312788`).
- **Stack:** Expo `~58.0.23`, React Native `0.88.1` (Fabric / New Architecture), TypeScript `~6.0.3` (strict), Supabase (Auth + Realtime + Edge Functions).
- **Languages & Currencies:** Bilingual `nb` + `en`; 6 currencies (`NOK`, `SEK`, `DKK`, `EUR`, `USD`, `GBP`).
- **Website:** Static bilingual site in `website/` deployed via Cloudflare Pages to `oversfinance.no` (no build step).

## Codebase Map
- `app/` — Expo Router entry (`app/index.tsx`).
- `src/domain/` — Types, budget/statistics/people engines, catalogs, category matcher, migrations (`STORAGE_KEY = "@oversiktsapp/v061"`).
- `src/components/` — Modals (`MoreMenuModal`, `ItemFormModal`, `CloudStatusModal`, `StatisticsModal`), `Header`, `Common`, and `forms/` (`IncomeForm`, `ExpenseForm`, `InsuranceForm`, `SubscriptionForm`, `GoalForm`).
- `src/screens/` — Main tab screens (`OverviewScreen`, etc.).
- `src/services/` & `src/hooks/` — Supabase client, auth (`authService.ts`), cloud sync (`useCloudSync.ts`).
- `src/i18n/` & `src/theme/` — Translations (`nb` + `en`), copy, Nordisk kalk & dyp skog design tokens (`#F3F5F3`, `#FFFFFF`, `#0B3427`, `#0B6B50`) + `Plus Jakarta Sans`.
- `supabase/` — SQL migrations and Edge Functions (e.g. Apple token revoke).
- `tests/` — Unit tests (`node:test`).

## Strict Engineering Rules
1. **NEVER use `LayoutAnimation.configureNext`** — causes fatal Fabric crashes on RN 0.88 / iOS 26 (`RCTComponentViewRegistry.mm:76`). Use pure React state for all expand/collapse toggles.
2. **Isolate `MoreMenuModal` `useEffect` hooks** — never mix `[visible, initialSection]` section resets with callback props or `session`/`joinCodeIntent` dependencies.
3. **Backwards compatibility** — never break legacy category/group keys in `catalogs.ts`, `translations.ts`, or `statisticsEngine.ts`, and never rename `STORAGE_KEY = "@oversiktsapp/v061"`.
4. **Zero personal info or secrets in tracked files** — never write personal names, personal emails, keys, or secrets into code, docs, or tests. Use `oversfinance.no` (`hei@`, `support@`, `privacy@`) and neutral test names.
5. **Windows / PowerShell 5.1** — chain commands with `;` (never `&&`). On OneDrive, avoid multiple `edit_file` calls to the same file in one turn.

## Tone, Copy & Naming
- **Chat language:** Respond to the user in **Norwegian**.
- **App copy:** Calm, minimalist, sober, non-advisory, always updated in both `nb` and `en`.
- **User-facing terminology:** Always use **«Budsjetter» / «Budgets»** (not «Husholdning») and **«Personer og avdelinger» / «People & departments»** in UI copy. Keep internal TS/DB identifiers unchanged.

## Verification & TestFlight Auto-Deploy
- After any app code change, always run:
  - `npm run typecheck`
  - `npm test`
- **While TestFlight Auto-Deploy is ON** (see `docs/STATUS.md`): once checks pass on app code changes, automatically:
  1. `git add` & `git commit` with a concise message
  2. `git push origin main`
  3. `npx eas-cli update --channel production --environment production --message "<short summary>" --non-interactive`
- Skip `eas-cli update` for pure docs/website-only changes (only commit + push to `main`).
- **Turn off auto-deploy** once v1.0 is live on the App Store.

## Token-Smart Workflow
- Keep chats focused on one topic/epic; use `/compact` after heavy UI screenshot rounds.
- Do 1–4 file edits directly instead of spawning subagents; reserve subagents for broad research/audits.
- Update `docs/STATUS.md` whenever a roadmap phase or major milestone completes.
