# Overs — Prosjektstatus og veikart

> **Sist oppdatert:** 2026-12-04
> **Versjon:** `0.2.0` på TestFlight (`production`-kanal)
> **TestFlight Auto-Deploy:** `ON` *(slås av ved App Store v1.0-lansering)*

---

## Hva som er ferdig (produktkjerne)
- **iPhone Duo-støtte (sammenleggbar iOS 27 / Expo SDK 58):** `app.json` satt til `"orientation": "default"`, ny responsiv layoutmotor (`src/domain/layoutMetrics.ts` + `src/hooks/useResponsiveLayout.ts`) basert på `useWindowDimensions` og asymmetriske safe-area-insets for både ytre skjerm (~466×678 pt), utbrettet indre skjerm (~669×951 pt / landskap ~951×669 pt) og Split View. Alle 17 modaler har `supportedOrientations`, asymmetrisk sidebeskyttelse og sentrerte ark/dialoger; Onboarding synkroniserer aktiv slide ved sammenlegging/utbrett. *(Merk: ny native `eas build` kreves for at `"orientation": "default"` i `app.json` skal tre i kraft i selve binærfilen.)*
- **Agent-native kjerne (Trinn 1):** Deterministisk handlings- og simuleringsmotor (`src/domain/agent/`) + lokal kommandolinje (`AgentCommandModal`) tilgjengelig rett fra Oversikt og `+ Legg til`. Støtter naturlig norsk/engelsk for å legge til/endre/fjerne poster, fordele på personer/avdelinger, oppdatere saldo, simulere hva-hvis og svare på nøkterne statusspørsmål — 100 % lokalt med forhåndsvisning av diff og 1-trykks Angre.
- Full visuell overgang til **Nordisk kalk & dyp skog** (`#F3F5F3` / `#FFFFFF` / `#0B3427` / `#0B6B50`) og **`Plus Jakarta Sans`** på tvers av både hele appen og alle 10 sider på `oversfinance.no` (inkl. interaktiv hero-forhåndsvisning for Privat, Familie og Bedrift).
- Multi-budsjett («Budsjetter») og «Personer og avdelinger» (`PersonKind`) med auto-oppretting av egen bruker ved første person.
- Dedikert oppsett for **Bedriftsbudsjett** (`budgetType === "business"`) med egne 5 hovedfaner (`Oversikt`, `Resultat`, `Inntekter`, `Avtaler`, `Likviditet`), 4-stegs bedrifts-onboarding, `eks. mva`-skjemaer, driftsresultat med margin og likviditets-/runway-oversikt.
- Solo-onboarding som standard + «Har du en invitasjonskode?» direkte på oversikten.
- Komplett norsk/engelsk kategoriløft på tvers av Inntekt, Utgifter, Forsikring (med nedtrekksmeny for selskap), Abonnement og Sparing (inkl. `Sparekonto` og hurtigforslag).
- Sanntids skysynk via Supabase, Apple/Google/e-postkode-innlogging, kontosletting med Apple token-tilbakekalling, native Apple-knapp, `privacyManifests`, 1024×1024 ikon, `expo-store-review`.
- Tospråklig statisk nettside i `website/` koblet til Cloudflare Pages (`oversfinance.pages.dev`), alle personlige spor ryddet fra kode/docs/tester.

---

## Fase 0 — Domene (`oversfinance.no`), e-post & privat repo *(nesten ferdig)*
- [x] Nettside bygget i `website/` og live på `oversfinance.pages.dev`
- [x] `oversfinance.no` registrert (auto-fornyelse AV; flyttes til Domeneshop før nov 2027)
- [x] Cloudflare DNS-sone opprettet med Resend-oppføringer bevart (`TXT resend._domainkey`, `TXT _dmarc`, `CNAME rsend → rsend-euw1.forge.rmta.net`, `CNAME send → send.forge.rmta.net`, grå sky / DNS only)
- [x] Navnetjenere (`mack.ns.cloudflare.com`, `marissa.ns.cloudflare.com`) forplantet hos Norid og `1.1.1.1`
- [ ] Bekreft at `oversfinance.no` er **Active** i Cloudflare
- [ ] Legg til Custom Domains `oversfinance.no` og `www.oversfinance.no` i Cloudflare Pages (`oversfinance`)
- [ ] Aktiver **Cloudflare Email Routing** for `hei@`, `support@`, `privacy@oversfinance.no` → innboks *(behold Resend-oppføringene urørt, verifiser at Resend fortsatt står som Verified)*
- [ ] Test HTTPS på `/`, `/privacy`, `/terms`, `/support`, `/en/privacy`
- [ ] Sett GitHub-repoet til **Private** (Cloudflare Pages fortsetter å bygge fra privat repo)
- [ ] Oppdater Supabase **Site URL** → `https://oversfinance.no` (behold `overs://auth/callback`) og Google OAuth Consent Screen → `oversfinance.no` + `hei@oversfinance.no`
- [ ] Slå på **Registrar lås** hos domene.no

---

## Fase 1 — Sikkerhetsopprydding *(manuelle punkter)*
- [ ] Flytt `admini/` (`AuthKey_*.p8` og nøkler) ut av OneDrive inn i passordbehandler og slett mappen fra OneDrive
- [x] Verifisert at Supabase-prosjektet kjører i EU/EØS (`eu-west-3`, West EU – Paris)
- [x] Verifisert DPA i Supabase, Resend og Cloudflare *(automatisk innlemmet i vilkårene hos alle tre)*

---

## Fase 2 — App Store Connect & gratis v1.0-lansering
Strategi: Lansér **v1.0 gratis uten kjøp i app** → lovlig **DSA Non-Trader** (ingen ENK/AS eller offentlig hjemmeadresse i starten).

- [ ] Siste TestFlight-finpuss (UI/UX-tilbakemeldinger, evt. skjule norsk `G` når valuta ≠ NOK)
- [ ] App Store Connect metadata (`no` + `en-US`): navn, undertittel, nøkkelord, beskrivelse
- [ ] 6 skjermbilder i `1320×2868 px` (iPhone 6.9") — norsk og engelsk *(valgfritt nå, påkrevd fra april 2027: egne iPhone Duo-skjermbilder i `1398×2034` ytre og `2007×2853` indre)*
- [ ] DSA-erklæring: **Non-Trader**
- [ ] App Privacy («ernæringsetikett» — se `docs/internal/App-Privacy-checklist.md`)
- [ ] App Review Notes (forklar lokal modus + Apple/Google/e-postkode-testing)
- [ ] Bump versjon til `1.0.0`, kjør `eas build --platform ios --profile production`, send inn med **Manuell utgivelse**
- [ ] Sett `TestFlight Auto-Deploy: OFF` her når v1.0 er live

---

## Fase 3–5 — Etter lansering (valideringsdrevet)
- **Fase 3 (Dag 1–60, 0 kr):** Myklansering til 25–50 testere → første 10–15 vurderinger → `r/privatøkonomi`, `r/norge`, Kode24, korte skjermopptak. v1.1: delbart anonymt prosentkort + lokale forfallspåminnelser.
- **Fase 4 (Dag 60–90+):** Ved tydelig retensjon (≥500–1 000 nedlastinger): ENK, DSA Trader, Apple Small Business Program (15 %), **Overs Pluss** via RevenueCat/StoreKit 2 (delt budsjett/skysynk/årsstatistikk; tidlige v1.0-brukere får bonus).
- **Fase 5 (Kun hvis validert):** Trinn 5A lokal CSV-import (0 kr, ingen PSD2). Trinn 5B Open Banking via lisensiert aggregator (f.eks. Enable Banking) kun ved dokumentert betalingsvilje.
