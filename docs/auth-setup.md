# Overs auth-oppsett (Apple, Google & E-post OTP)

## Installert i appen
Supabase-klienten bruker `@supabase/supabase-js` (PKCE-flyt), `react-native-url-polyfill`, `expo-secure-store` (chunked), `expo-apple-authentication`, `expo-web-browser` og `expo-linking`.

## Supabase URL Configuration
- Site URL: `https://grevelen.github.io/oversiktsapp/`
- Redirect URLs: `overs://auth/callback`

## Supabase Providers

### 1. Apple (iOS)
Aktivert via native Sign in with Apple (`expo-apple-authentication`). Må alltid vises minst like fremtredende som Google på iOS (App Store Guideline 4.8).

### 2. Google (iOS, Android & Web)
1. Opprett **OAuth 2.0 Client ID (Web application)** i Google Cloud Console.
2. Legg til Authorized redirect URI: `https://<YOUR_PROJECT_REF>.supabase.co/auth/v1/callback`.
3. Publiser OAuth Consent Screen.
4. Lim inn Client ID og Client Secret under **Supabase → Authentication → Providers → Google**.

### 3. E-post (6-sifret engangskode / OTP)
1. Aktiver **Email** under **Supabase → Authentication → Providers**.
2. Tilpass e-postmalen under **Authentication → Email Templates → Magic Link** til norsk og vis tydelig `{{ .Token }}` (gjerne også i emnefeltet for iOS-autofyll).
3. **Viktig før produksjon:** Sett opp egendefinert SMTP (f.eks. Resend) under **Project Settings → Auth → SMTP**, siden Supabases innebygde SMTP har lav sendingsgrense (~2 e-poster/time).

## Release-gate
Før ny produksjonsrelease:
- Kontosletting fungerer for både Apple-, Google- og e-postbrukere (migrering `0007` kjørt).
- App Store Connect App Privacy er oppdatert.
- RLS-test verifiserer at brukere kun leser egen `user_data` og egne grupper.
