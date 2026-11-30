# Oppsett av Sign in with Apple token-tilbakekalling (Supabase Edge Function)

Apple krever (TN3194 / App Review Guideline 5.1.1(v)) at Sign in with Apple-tokens tilbakekalles når en bruker sletter kontoen sin i appen.

Edge Function ligger klar i `supabase/functions/revoke-apple-token/index.ts`.

## Slik aktiverer du den før App Store-innsending

1. Logg inn i Supabase CLI (hvis du ikke allerede er koblet til prosjektet):
   ```powershell
   npx supabase login
   npx supabase link --project-ref <DIN_PROJECT_REF>
   ```

2. Legg inn de fire hemmelighetene i Supabase (bruk verdiene fra Apple Developer → Keys → Sign in with Apple `.p8`-nøkkelen):
   ```powershell
   npx supabase secrets set APPLE_TEAM_ID="<DITT_10_TEGNS_TEAM_ID>"
   npx supabase secrets set APPLE_KEY_ID="<DIN_10_TEGNS_KEY_ID>"
   npx supabase secrets set APPLE_CLIENT_ID="com.grevelen.overs"
   ```
   For selve `.p8`-nøkkelen (erstatt linjeskift med `\n` eller les direkte fra fil):
   ```powershell
   $key = (Get-Content -Raw "<STI_TIL_AuthKey.p8>").Replace("`r`n", "\n").Replace("`n", "\n")
   npx supabase secrets set APPLE_PRIVATE_KEY="$key"
   ```

3. Deploy Edge Function:
   ```powershell
   npx supabase functions deploy revoke-apple-token
   ```

> **Sikkerhet:** `.p8`-nøkkelen lagres kun kryptert som Supabase Secret på serversiden — aldri i app-koden eller i klienten.
