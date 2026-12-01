import type { AppLocale } from "./types";

export const APP_STORE_URL_NB = "https://apps.apple.com/no/app/id6829312788";
export const APP_STORE_URL_EN = "https://apps.apple.com/app/id6829312788";

export function formatInviteCode(rawCode: string): string {
  const digits = rawCode.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 4) return digits;
  return `${digits.slice(0, 4)} ${digits.slice(4)}`;
}

export function getAppDownloadUrl(locale: AppLocale): string {
  return locale === "en" ? APP_STORE_URL_EN : APP_STORE_URL_NB;
}

export type BudgetInviteMessage = {
  subject: string;
  body: string;
  downloadUrl: string;
  formattedCode: string;
  deepLink: string;
};

export function buildBudgetInviteMessage(params: {
  budgetName: string;
  inviterName?: string | null;
  rawCode: string;
  locale: AppLocale;
}): BudgetInviteMessage {
  const { budgetName, rawCode, locale } = params;
  const cleanBudget =
    budgetName.trim() || (locale === "en" ? "Budget" : "Budsjett");
  const cleanInviter = (params.inviterName || "").trim();
  const digits = rawCode.replace(/\D/g, "").slice(0, 8);
  const formattedCode = formatInviteCode(digits);
  const downloadUrl = getAppDownloadUrl(locale);
  const deepLink = `overs://join?code=${digits}`;

  if (locale === "en") {
    const invitedBy = cleanInviter ? ` by ${cleanInviter}` : "";
    return {
      subject: `Invitation to the budget “${cleanBudget}” in Overs`,
      body: [
        `Hi! You have been invited to join the budget “${cleanBudget}”${invitedBy}.`,
        "",
        `Invite code: ${formattedCode}`,
        "(The code is valid for 24 hours.)",
        "",
        `Don’t have the app yet? You can download it here: ${downloadUrl}`,
      ].join("\n"),
      downloadUrl,
      formattedCode,
      deepLink,
    };
  }

  const invitedBy = cleanInviter ? ` av ${cleanInviter}` : "";
  return {
    subject: `Invitasjon til budsjettet «${cleanBudget}» i Overs`,
    body: [
      `Hei! Du er invitert til å bli med i budsjettet «${cleanBudget}»${invitedBy}.`,
      "",
      `Invitasjonskode: ${formattedCode}`,
      "(Koden er gyldig i 24 timer.)",
      "",
      `Har du ikke appen kan du laste ned her: ${downloadUrl}`,
    ].join("\n"),
    downloadUrl,
    formattedCode,
    deepLink,
  };
}

export function buildMailtoUrl(params: {
  to?: string;
  subject: string;
  body: string;
}): string {
  const to = (params.to || "").trim();
  const recipient = to ? encodeURIComponent(to) : "";
  const query = `subject=${encodeURIComponent(params.subject)}&body=${encodeURIComponent(params.body)}`;
  return `mailto:${recipient}?${query}`;
}

export function buildGmailAppUrl(params: {
  to?: string;
  subject: string;
  body: string;
}): string {
  const to = (params.to || "").trim();
  const parts = [
    to ? `to=${encodeURIComponent(to)}` : "",
    `subject=${encodeURIComponent(params.subject)}`,
    `body=${encodeURIComponent(params.body)}`,
  ].filter(Boolean);
  return `googlegmail:///co?${parts.join("&")}`;
}

export function buildGmailWebUrl(params: {
  to?: string;
  subject: string;
  body: string;
}): string {
  const to = (params.to || "").trim();
  const parts = [
    "view=cm",
    "fs=1",
    to ? `to=${encodeURIComponent(to)}` : "",
    `su=${encodeURIComponent(params.subject)}`,
    `body=${encodeURIComponent(params.body)}`,
  ].filter(Boolean);
  return `https://mail.google.com/mail/?${parts.join("&")}`;
}

export function extractJoinCodeFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const match = url.match(/[?&#]code=([0-9\s-]{6,12})/i);
    if (!match) return null;
    const digits = match[1].replace(/\D/g, "");
    return digits.length === 8 ? digits : null;
  } catch {
    return null;
  }
}
