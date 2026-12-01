import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  APP_STORE_URL_EN,
  APP_STORE_URL_NB,
  buildBudgetInviteMessage,
  buildGmailAppUrl,
  buildGmailWebUrl,
  buildMailtoUrl,
  extractJoinCodeFromUrl,
  formatInviteCode,
} from "../src/domain/inviteMessage";

describe("inviteMessage", () => {
  it("formats invite codes cleanly with a 4+4 space split", () => {
    assert.equal(formatInviteCode("12345678"), "1234 5678");
    assert.equal(formatInviteCode("1234-5678"), "1234 5678");
    assert.equal(formatInviteCode("1234"), "1234");
    assert.equal(formatInviteCode("12 34 56 78 99"), "1234 5678");
  });

  it("builds bilingual budget invite messages with fallback budget name and optional inviter", () => {
    const nb = buildBudgetInviteMessage({
      budgetName: "  Fellesbudsjett  ",
      inviterName: "  Alex ",
      rawCode: "1234-5678",
      locale: "nb",
    });
    assert.equal(nb.subject, "Invitasjon til budsjettet «Fellesbudsjett» i Overs");
    assert.equal(nb.formattedCode, "1234 5678");
    assert.equal(nb.downloadUrl, APP_STORE_URL_NB);
    assert.equal(nb.deepLink, "overs://join?code=12345678");
    assert.ok(nb.body.includes("«Fellesbudsjett» av Alex."));
    assert.ok(nb.body.includes("Invitasjonskode: 1234 5678"));
    assert.ok(nb.body.includes(APP_STORE_URL_NB));

    const nbFallback = buildBudgetInviteMessage({
      budgetName: "   ",
      inviterName: null,
      rawCode: "87654321",
      locale: "nb",
    });
    assert.equal(nbFallback.subject, "Invitasjon til budsjettet «Budsjett» i Overs");
    assert.ok(nbFallback.body.includes("«Budsjett»."));

    const en = buildBudgetInviteMessage({
      budgetName: "Nordic Studio AS",
      inviterName: "Sam",
      rawCode: "11223344",
      locale: "en",
    });
    assert.equal(en.subject, "Invitation to the budget “Nordic Studio AS” in Overs");
    assert.equal(en.formattedCode, "1122 3344");
    assert.equal(en.downloadUrl, APP_STORE_URL_EN);
    assert.equal(en.deepLink, "overs://join?code=11223344");
    assert.ok(en.body.includes("“Nordic Studio AS” by Sam."));
    assert.ok(en.body.includes("Invite code: 1122 3344"));
    assert.ok(en.body.includes(APP_STORE_URL_EN));

    const enFallback = buildBudgetInviteMessage({
      budgetName: "",
      rawCode: "99887766",
      locale: "en",
    });
    assert.equal(enFallback.subject, "Invitation to the budget “Budget” in Overs");
    assert.ok(enFallback.body.includes("“Budget”."));
  });

  it("builds properly encoded mailto, Gmail app, and Gmail web URLs", () => {
    const params = {
      to: " team@oversfinance.no ",
      subject: "Invitasjon til budsjett",
      body: "Hei!\nKode: 1234 5678",
    };

    const mailto = buildMailtoUrl(params);
    assert.equal(
      mailto,
      `mailto:${encodeURIComponent("team@oversfinance.no")}?subject=${encodeURIComponent(params.subject)}&body=${encodeURIComponent(params.body)}`,
    );

    const mailtoNoRecipient = buildMailtoUrl({
      subject: params.subject,
      body: params.body,
    });
    assert.ok(mailtoNoRecipient.startsWith("mailto:?subject="));

    const gmailApp = buildGmailAppUrl(params);
    assert.equal(
      gmailApp,
      `googlegmail:///co?to=${encodeURIComponent("team@oversfinance.no")}&subject=${encodeURIComponent(params.subject)}&body=${encodeURIComponent(params.body)}`,
    );

    const gmailAppNoRecipient = buildGmailAppUrl({
      subject: params.subject,
      body: params.body,
    });
    assert.ok(gmailAppNoRecipient.startsWith("googlegmail:///co?subject="));
    assert.equal(gmailAppNoRecipient.includes("to="), false);

    const gmailWeb = buildGmailWebUrl(params);
    assert.equal(
      gmailWeb,
      `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent("team@oversfinance.no")}&su=${encodeURIComponent(params.subject)}&body=${encodeURIComponent(params.body)}`,
    );

    const gmailWebNoRecipient = buildGmailWebUrl({
      subject: params.subject,
      body: params.body,
    });
    assert.ok(
      gmailWebNoRecipient.startsWith("https://mail.google.com/mail/?view=cm&fs=1&su="),
    );
    assert.equal(gmailWebNoRecipient.includes("&to="), false);
  });

  it("extracts 8-digit join codes from deep links and ignores invalid inputs", () => {
    assert.equal(extractJoinCodeFromUrl("overs://join?code=12345678"), "12345678");
    assert.equal(
      extractJoinCodeFromUrl("https://oversfinance.no/join?foo=1&code=1234-5678"),
      "12345678",
    );
    assert.equal(
      extractJoinCodeFromUrl("overs://join#code=1234 5678"),
      "12345678",
    );
    assert.equal(extractJoinCodeFromUrl("overs://join?code=123456"), null);
    assert.equal(extractJoinCodeFromUrl("overs://join?code=123456789"), null);
    assert.equal(extractJoinCodeFromUrl("overs://join?other=12345678"), null);
    assert.equal(extractJoinCodeFromUrl(null), null);
    assert.equal(extractJoinCodeFromUrl(undefined), null);
    assert.equal(extractJoinCodeFromUrl(""), null);
  });
});
