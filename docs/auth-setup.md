# Overs auth-oppsett (Apple, Google & E-post OTP)

## Installert i appen
Supabase-klienten bruker `@supabase/supabase-js` (PKCE-flyt), `react-native-url-polyfill`, `expo-secure-store` (chunked), `expo-apple-authentication`, `expo-crypto`, `expo-web-browser` og `expo-linking`.

## Supabase URL Configuration
- Site URL: `https://oversfinance.no`
- Redirect URLs: `overs://auth/callback`, `https://oversfinance.no/**`

## Supabase Providers

### 1. Apple (iOS)
Aktivert via native Sign in with Apple (`expo-apple-authentication`). Må alltid vises minst like fremtredende som Google på iOS (App Store Guideline 4.8).

### 2. Google (iOS direkte PKCE + fallback for Android/Web)
For at iOS skal vise **«Overs» ønsker å bruke «google.com»** og Google skal vise **«Logg på Overs»** (i stedet for `*.supabase.co`) helt gratis uten Supabase Pro Custom Domain:

1. Åpne **Google Cloud Console → Google Auth platform → Clients → Create client**:
   - Velg **iOS**
   - Bundle ID: `com.grevelen.overs`
   - Kopier **Client ID** (`<ID>.apps.googleusercontent.com`).
2. I **Supabase → Authentication → Sign In / Providers → Google**:
   - Legg til iOS Client ID i feltet **Client IDs** (kommaseparert **etter** eksisterende Web Client ID — Web Client ID må stå først for at Android/Web-fallback skal fungere).
   - Lagre.
3. I **EAS Environment Variables** (og lokal `.env`):
   - Sett `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID=<DIN_IOS_CLIENT_ID>.apps.googleusercontent.com` for `production` (og evt. `preview`/`development`).
4. *(Anbefalt før neste native TestFlight-build)*:
   - Legg til den reverserte klient-ID-en i `app.json` under `"scheme"`:
     `"scheme": ["overs", "com.googleusercontent.apps.<DIN_IOS_CLIENT_ID_PREFIX>"]`.

*(Hvis `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` ikke er satt, eller på Android/Web, faller appen automatisk tilbake til standard Supabase OAuth med Web Client ID.)*

### 3. E-post (6-sifret engangskode / OTP)
1. Aktiver **Email** under **Supabase → Authentication → Sign In / Providers → Email**.
2. Sett **Email OTP Expiration** til f.eks. `600` (10 minutter) og bekreft at **Email OTP Length** er `6`.
3. Sett opp Custom SMTP (Resend med verifisert domene `oversfinance.no`) under **Authentication → Emails → SMTP Settings**.
4. **Viktig:** Oppdater **BÅDE** disse to malene under **Authentication → Emails → Templates** til norsk med `{{ .Token }}` (og fjern `{{ .ConfirmationURL }}`):
   - **Confirm sign up** *(brukes første gang en ny e-postadresse logger inn)*
   - **Magic link or OTP** *(brukes ved alle påfølgende innlogginger)*
   - Subject: `Din kode til Overs: {{ .Token }}`

## Databasemigreringer
Kjør `supabase/migrations/0008_profile_display_name_sync.sql` i Supabase SQL Editor slik at endringer i visningsnavn alltid synkroniseres mellom `auth.users` og `public.profiles` (brukes i grupper og deling).

## Release-gate
Før ny produksjonsrelease:
- Kontosletting fungerer for både Apple-, Google- og e-postbrukere (migrering `0007` + `0008` kjørt).
- App Store Connect App Privacy er oppdatert.
- RLS-test verifiserer at brukere kun leser egen `user_data` og egne grupper.
