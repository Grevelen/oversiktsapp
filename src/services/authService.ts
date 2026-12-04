import { Platform } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import type { Session } from "@supabase/supabase-js";
import type { Icon } from "../domain/types";
import { getFormattingPreferences } from "../domain/formatters";
import { supabase } from "./supabase";
import { getAccountDeletionBlockers } from "./householdService";

const trAuth = (nb: string, en: string): string =>
  getFormattingPreferences().locale === "en" ? en : nb;

WebBrowser.maybeCompleteAuthSession();

const AUTH_REDIRECT_URL = Linking.createURL("auth/callback");
const GOOGLE_IOS_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || "";
const GOOGLE_AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

function safeDecodeComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function extractParamsFromCallbackUrl(url: string): Record<string, string> {
  const params = Object.create(null) as Record<string, string>;
  const queryStart = url.indexOf("?");
  const hashStart = url.indexOf("#");

  const queryPart =
    queryStart >= 0
      ? url.slice(queryStart + 1, hashStart >= 0 ? hashStart : undefined)
      : "";
  const hashPart = hashStart >= 0 ? url.slice(hashStart + 1) : "";

  for (const segment of [queryPart, hashPart]) {
    if (!segment) continue;
    for (const pair of segment.split("&")) {
      if (!pair) continue;
      const eqIdx = pair.indexOf("=");
      const rawKey = eqIdx >= 0 ? pair.slice(0, eqIdx) : pair;
      const rawVal = eqIdx >= 0 ? pair.slice(eqIdx + 1) : "";
      if (!rawKey) continue;
      const key = safeDecodeComponent(rawKey);
      if (key === "__proto__" || key === "constructor" || key === "prototype") {
        continue;
      }
      params[key] = safeDecodeComponent(rawVal);
    }
  }
  return params;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += alphabet[b0 >> 2];
    out += alphabet[((b0 & 3) << 4) | (b1 >> 4)];
    if (i + 1 < bytes.length) out += alphabet[((b1 & 15) << 2) | (b2 >> 6)];
    if (i + 2 < bytes.length) out += alphabet[b2 & 63];
  }
  return out;
}

function base64ToBase64Url(base64: string): string {
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function buildGoogleIosRedirectUri(iosClientId: string): string {
  const prefix = iosClientId.replace(/\.apps\.googleusercontent\.com$/i, "");
  return `com.googleusercontent.apps.${prefix}:/oauthredirect`;
}

async function syncProfileDisplayName(
  userId: string,
  displayName: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("profiles")
    .update({ display_name: displayName, updated_at: now })
    .eq("id", userId)
    .select("id");

  if (error || !data?.length) {
    // Best-effort upsert fallback when migration 0008 (insert policy) is applied
    await supabase
      .from("profiles")
      .upsert(
        { id: userId, display_name: displayName, updated_at: now },
        { onConflict: "id" },
      );
  }
}

export async function getSession(): Promise<Session | null> {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export function onAuthStateChange(callback: (session: Session | null) => void) {
  return supabase.auth.onAuthStateChange((_event, session) =>
    callback(session),
  );
}

export async function signInWithApple(): Promise<Session | null> {
  const rawNonce = bytesToBase64Url(Crypto.getRandomBytes(32));
  const hashedNonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    rawNonce,
    { encoding: Crypto.CryptoEncoding.HEX },
  );

  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
    nonce: hashedNonce,
  });

  if (!credential.identityToken) {
    throw new Error(
      trAuth(
        "Apple returnerte ingen identitetstoken.",
        "Apple did not return an identity token.",
      ),
    );
  }

  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "apple",
    token: credential.identityToken,
    nonce: rawNonce,
  });
  if (error) throw error;

  const fullName = [
    credential.fullName?.givenName,
    credential.fullName?.familyName,
  ]
    .filter(Boolean)
    .join(" ")
    .trim();

  if (fullName && data.user) {
    await supabase.auth.updateUser({ data: { full_name: fullName } });
    await syncProfileDisplayName(data.user.id, fullName);
  }

  return data.session;
}

/**
 * Direct Google Authorization Code + PKCE flow on iOS.
 * Hits accounts.google.com directly (so iOS shows "google.com" and Google shows
 * "Overs" instead of the supabase.co project hostname), then signs into Supabase
 * using signInWithIdToken with SHA-256 nonce verification.
 */
async function signInWithGoogleDirectIos(
  iosClientId: string,
): Promise<Session | null> {
  const redirectUri = buildGoogleIosRedirectUri(iosClientId);
  const codeVerifier = bytesToBase64Url(Crypto.getRandomBytes(48));
  const codeChallengeBase64 = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    codeVerifier,
    { encoding: Crypto.CryptoEncoding.BASE64 },
  );
  const codeChallenge = base64ToBase64Url(codeChallengeBase64);

  const rawNonce = bytesToBase64Url(Crypto.getRandomBytes(32));
  const hashedNonce = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    rawNonce,
    { encoding: Crypto.CryptoEncoding.HEX },
  );
  const oauthState = bytesToBase64Url(Crypto.getRandomBytes(16));

  const query = new URLSearchParams({
    client_id: iosClientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    nonce: hashedNonce,
    state: oauthState,
    prompt: "select_account",
  });

  const authUrl = `${GOOGLE_AUTH_ENDPOINT}?${query.toString()}`;
  const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);

  if (result.type !== "success" || !result.url) {
    return null;
  }

  const params = extractParamsFromCallbackUrl(result.url);
  if (params.error_description || params.error) {
    throw new Error(
      params.error_description ||
        trAuth(
          "Google-innloggingen ble avbrutt.",
          "Google sign-in was cancelled.",
        ),
    );
  }

  if (params.state !== oauthState) {
    throw new Error(
      trAuth(
        "Innloggingen kunne ikke verifiseres. Prøv igjen.",
        "Sign-in could not be verified. Please try again.",
      ),
    );
  }

  if (!params.code) {
    throw new Error(
      trAuth(
        "Mottok ingen gyldig innloggingskode fra Google.",
        "Did not receive a valid sign-in code from Google.",
      ),
    );
  }

  const tokenBody = new URLSearchParams({
    client_id: iosClientId,
    code: params.code,
    code_verifier: codeVerifier,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  });

  const tokenRes = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: tokenBody.toString(),
  });

  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    id_token?: string;
    access_token?: string;
    error_description?: string;
    error?: string;
  };

  if (!tokenRes.ok || !tokenJson.id_token) {
    throw new Error(
      tokenJson.error_description ||
        tokenJson.error ||
        trAuth(
          "Kunne ikke hente identitetstoken fra Google.",
          "Could not fetch identity token from Google.",
        ),
    );
  }

  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "google",
    token: tokenJson.id_token,
    access_token: tokenJson.access_token,
    nonce: rawNonce,
  });
  if (error) throw error;
  return data.session;
}

export async function signInWithGoogle(): Promise<Session | null> {
  if (Platform.OS === "ios" && GOOGLE_IOS_CLIENT_ID) {
    return signInWithGoogleDirectIos(GOOGLE_IOS_CLIENT_ID);
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: AUTH_REDIRECT_URL,
      skipBrowserRedirect: true,
      queryParams: {
        prompt: "select_account",
      },
    },
  });

  if (error) throw error;
  if (!data?.url) {
    throw new Error(
      trAuth(
        "Kunne ikke starte Google-innlogging.",
        "Could not start Google sign-in.",
      ),
    );
  }

  const result = await WebBrowser.openAuthSessionAsync(
    data.url,
    AUTH_REDIRECT_URL,
  );

  if (result.type !== "success" || !result.url) {
    return null;
  }

  const params = extractParamsFromCallbackUrl(result.url);
  if (params.error_description || params.error) {
    throw new Error(
      params.error_description ||
        trAuth(
          "Google-innloggingen ble avbrutt.",
          "Google sign-in was cancelled.",
        ),
    );
  }

  if (params.code) {
    const exchanged = await supabase.auth.exchangeCodeForSession(params.code);
    if (exchanged.error) throw exchanged.error;
    return exchanged.data.session;
  }

  throw new Error(
    trAuth(
      "Mottok ingen gyldig innloggingskode fra Google.",
      "Did not receive a valid sign-in code from Google.",
    ),
  );
}

export async function sendEmailOtp(rawEmail: string): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    throw new Error(
      trAuth(
        "Skriv inn en gyldig e-postadresse.",
        "Enter a valid email address.",
      ),
    );
  }
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: true,
    },
  });
  if (error) throw error;
}

export async function verifyEmailOtp(
  rawEmail: string,
  rawToken: string,
): Promise<Session | null> {
  const email = rawEmail.trim().toLowerCase();
  const token = rawToken.replace(/\D/g, "").slice(0, 6);
  if (token.length !== 6) {
    throw new Error(
      trAuth(
        "Skriv inn den 6-sifrede koden fra e-posten.",
        "Enter the 6-digit code from the email.",
      ),
    );
  }
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "email",
  });
  if (error) throw error;
  return data.session;
}

export async function updateUserDisplayName(
  rawName: string,
): Promise<{ displayName: string; session: Session | null }> {
  const trimmed = rawName.trim();
  if (!trimmed) {
    throw new Error(trAuth("Skriv inn et navn.", "Enter a name."));
  }
  if (trimmed.length > 80) {
    throw new Error(
      trAuth(
        "Navnet kan være maks 80 tegn.",
        "Name can be at most 80 characters.",
      ),
    );
  }

  const { data, error } = await supabase.auth.updateUser({
    data: { full_name: trimmed },
  });
  if (error) throw error;

  if (data.user?.id) {
    await syncProfileDisplayName(data.user.id, trimmed);
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const nextSession = sessionData.session
    ? {
        ...sessionData.session,
        user: data.user ? { ...data.user } : { ...sessionData.session.user },
      }
    : null;

  return { displayName: trimmed, session: nextSession };
}

export function getAuthProviderLabel(session: Session | null): string {
  const provider = session?.user.app_metadata?.provider;
  if (provider === "apple") return "Apple";
  if (provider === "google") return "Google";
  if (provider === "email") return trAuth("E-post", "Email");
  return trAuth("Konto", "Account");
}

export function getAuthProviderIcon(session: Session | null): Icon {
  const provider = session?.user.app_metadata?.provider;
  if (provider === "apple") return "logo-apple";
  if (provider === "google") return "logo-google";
  if (provider === "email") return "mail-outline";
  return "person-outline";
}

export function getEditableDisplayName(session: Session | null): string {
  const metadata = session?.user.user_metadata || {};
  const combinedName = [metadata.given_name, metadata.family_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return String(metadata.full_name || metadata.name || combinedName || "").trim();
}

export function getUserDisplayName(session: Session | null): string {
  return (
    getEditableDisplayName(session) ||
    session?.user.email ||
    trAuth("Overs-bruker", "Overs user")
  );
}

export function getUserInitial(session: Session | null): string {
  const name = getUserDisplayName(session).trim();
  return name ? name.slice(0, 1).toLocaleUpperCase("nb-NO") : "O";
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

function isAppleSignedInSession(session: Session | null): boolean {
  if (!session) return false;
  if (session.user.app_metadata?.provider === "apple") return true;
  if (
    Array.isArray(session.user.identities) &&
    session.user.identities.some((identity) => identity.provider === "apple")
  ) {
    return true;
  }
  return false;
}

export async function deleteCurrentAccount(
  session?: Session | null,
): Promise<void> {
  const activeSession = session ?? (await getSession());

  // Failsafe: never prompt Apple re-auth or revoke Sign in with Apple tokens
  // if the user still owns a shared budget with other members.
  if (activeSession?.user?.id) {
    const blockers = await getAccountDeletionBlockers(activeSession.user.id);
    if (blockers.length > 0) {
      throw new Error(
        trAuth(
          "Du eier et delt budsjett med andre medlemmer. Overfør eierskapet til et annet medlem eller slett budsjettet før du sletter kontoen.",
          "You own a shared budget with other members. Transfer ownership to another member or delete the budget before deleting your account.",
        ),
      );
    }
  }

  // Apple App Review Guideline 5.1.1(v) / TN3194: revoke Sign in with Apple tokens before account deletion.
  if (Platform.OS === "ios" && isAppleSignedInSession(activeSession)) {
    let authorizationCode: string | null = null;
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [],
      });
      authorizationCode = credential.authorizationCode;
    } catch (error: unknown) {
      const code =
        typeof error === "object" && error && "code" in error
          ? String((error as { code?: unknown }).code)
          : "";
      if (code === "ERR_REQUEST_CANCELED") {
        throw new Error(
          trAuth(
            "Kontosletting ble avbrutt.",
            "Account deletion was cancelled.",
          ),
        );
      }
      throw new Error(
        trAuth(
          "Kunne ikke bekrefte med Apple før sletting. Prøv igjen.",
          "Could not verify with Apple before deleting your account. Please try again.",
        ),
      );
    }

    if (authorizationCode) {
      const { error: revokeError } = await supabase.functions.invoke(
        "revoke-apple-token",
        {
          body: { authorizationCode },
        },
      );
      if (revokeError) {
        const raw = revokeError.message || "";
        // Only allow skipping Apple token revocation in local development when the Edge Function is not deployed yet.
        const isDev = typeof __DEV__ !== "undefined" && __DEV__;
        const isNotDeployed =
          isDev &&
          (raw.includes("404") ||
            raw.toLowerCase().includes("not found") ||
            raw.toLowerCase().includes("not configured"));
        if (!isNotDeployed) {
          throw new Error(
            trAuth(
              "Kunne ikke koble fra Apple-innloggingen akkurat nå. Prøv igjen.",
              "Could not revoke Sign in with Apple right now. Please try again.",
            ),
          );
        }
      }
    }
  }

  const { error } = await supabase.rpc("delete_current_account");
  if (error) {
    if (
      error.message
        ?.toLowerCase()
        .includes("transfer or remove group members before deleting account")
    ) {
      throw new Error(
        trAuth(
          "Du eier et delt budsjett med andre medlemmer. Overfør eierskapet til et annet medlem eller slett budsjettet før du sletter kontoen.",
          "You own a shared budget with other members. Transfer ownership to another member or delete the budget before deleting your account.",
        ),
      );
    }
    throw error;
  }
  await supabase.auth.signOut({ scope: "local" });
}
