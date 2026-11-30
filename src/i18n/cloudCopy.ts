import type { ActiveWorkspace, AppLocale } from "../domain/types";

export function cloudStorageInfoText(
  locale: AppLocale,
  mode: "signed-out" | "personal" | "household" | "privacy",
): string {
  const isEn = locale === "en";
  if (mode === "signed-out") {
    return isEn
      ? "Signing in backs up income, expenses, insurance, subscriptions, savings goals, people, departments, and custom categories in My Cloud. Nothing is shared until you create or join a shared budget. Overs never stores bank logins or card details."
      : "Innlogging lagrer inntekter, utgifter, forsikringer, abonnement, sparemål, personer, avdelinger og egne kategorier i Min sky. Ingenting deles før du oppretter eller blir med i et delt budsjett. Overs lagrer ingen bankinnlogging eller kortinformasjon.";
  }
  if (mode === "household") {
    return isEn
      ? "Income, expenses, insurance, subscriptions, savings goals, people, departments, and custom categories in this budget sync automatically across its members. Overs never stores bank logins or card details."
      : "Inntekter, utgifter, forsikringer, abonnement, sparemål, personer, avdelinger og egne kategorier i dette budsjettet synkroniseres automatisk mellom medlemmene. Overs lagrer ingen bankinnlogging eller kortinformasjon.";
  }
  if (mode === "privacy") {
    return isEn
      ? "Data is cached locally on your device. When signed in, income, expenses, insurance, subscriptions, savings goals, people, departments, and custom categories sync to My Cloud. Data in shared budgets is accessible to their members. Overs never stores bank logins or card details."
      : "Data lagres lokalt på enheten som mellomlager. Når du er innlogget synkroniseres inntekter, utgifter, forsikringer, abonnement, sparemål, personer, avdelinger og egne kategorier med Min sky. Data i delte budsjetter er tilgjengelige for medlemmene. Overs lagrer ingen bankinnlogging eller kortinformasjon.";
  }
  return isEn
    ? "Income, expenses, insurance, subscriptions, savings goals, people, departments, and custom categories are stored with your Overs account and synced across devices you sign in to. Overs never stores bank logins or card details."
    : "Inntekter, utgifter, forsikringer, abonnement, sparemål, personer, avdelinger og egne kategorier lagres knyttet til din Overs-konto og synkroniseres mellom enheter du logger inn på. Overs lagrer ingen bankinnlogging eller kortinformasjon.";
}

export function cloudStorageModeForWorkspace(
  signedIn: boolean,
  workspace: ActiveWorkspace,
): "signed-out" | "personal" | "household" {
  if (!signedIn) return "signed-out";
  return workspace.kind === "household" ? "household" : "personal";
}
