# App Store Connect – App Privacy for Overs

Oppdater svarene i App Store Connect slik at de samsvarer 100 % med `app.json` (`privacyManifests`) før innsending til App Store.

## Data knyttet til brukeren (Linked to User, Tracking = No)
- **Contact Info → Email Address:** e-postadresse fra Apple, Google eller e-postinnlogging (kun når brukeren velger å opprette konto).
- **Contact Info → Name:** visningsnavn brukeren selv velger eller mottar fra Apple/Google.
- **Identifiers → User ID:** Supabase Auth user ID.
- **Financial Info → Other Financial Info:** økonomiske tall brukeren selv registrerer i skyen (inntekter, utgifter, gjeld, forsikringer, abonnement og sparemål).
- **User Content → Other User Content:** fritekstnotater, egne kategorinavn, budsjettnavn og navn på personer/avdelinger som brukeren registrerer.

## Formål (for alle punktene over)
- **App Functionality:** kontoinnlogging, sikkerhetskopiering, synkronisering mellom egne enheter, delte budsjetter, autentisering og misbruksbeskyttelse.

## Ikke samlet inn / ikke brukt til
- Ingen annonsering (verken tredjeparts eller egen markedsføring).
- Ingen sporing på tvers av andre selskapers apper eller nettsteder (`NSPrivacyTracking: false`).
- Ingen tredjeparts analyse-SDK-er, krasjrapportering eller ekstern KI-deling.
- Ingen bankinnlogging, kontonummer eller betalingskortinformasjon.

## Kontroll før innsending til App Store v1.0
- [x] Kjørt `supabase/migrations/0012_member_email_minimization.sql` i Supabase SQL Editor.
- [x] Verifisert at Supabase-prosjektet kjører i EU/EØS (`eu-west-3`, West EU – Paris, Frankrike).
- [x] Verifisert DPA i Supabase, Resend og Cloudflare *(automatisk innlemmet i vilkårene hos alle tre)*.
- [x] Deployet og testet `revoke-apple-token` ende-til-ende på fysisk iPhone med Sign in with Apple (`HTTP 200`, Guideline 5.1.1(v) / TN3194).
- [ ] Verifiser `200 OK` over HTTPS på `oversfinance.no/privacy`, `/terms`, `/support`, `/en/privacy`, `/en/terms` og `/en/support`.
- [ ] Kontroller Xcode Privacy Report ved produksjonsbygg (sjekk at ingen pakke krever ekstra `NSPrivacyAccessedAPITypes` som `SystemBootTime`).
- [ ] Synk `version` til `1.0.0` i både `app.json` og `package.json`.
- [ ] Unngå tredjeparts merkenavn (f.eks. Netflix, Spotify, Apple TV+) i App Store-skjermbildene.
