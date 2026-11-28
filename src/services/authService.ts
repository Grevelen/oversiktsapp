import * as AppleAuthentication from "expo-apple-authentication";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";

WebBrowser.maybeCompleteAuthSession();

const AUTH_REDIRECT_URL = Linking.createURL("auth/callback");

function extractParamsFromCallbackUrl(url: string): Record<string, string> {
  const params: Record<string, string> = {};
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
      const [rawKey, rawVal] = pair.split("=");
      if (!rawKey) continue;
      params[decodeURIComponent(rawKey)] = decodeURIComponent(rawVal || "");
    }
  }
  return params;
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
  const credential = await AppleAuthentication.signInAsync({
    requestedScopes: [
      AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
      AppleAuthentication.AppleAuthenticationScope.EMAIL,
    ],
  });

  if (!credential.identityToken) {
    throw new Error("Apple returnerte ingen identitetstoken.");
  }

  const { data, error } = await supabase.auth.signInWithIdToken({
    provider: "apple",
    token: credential.identityToken,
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
  }

  return data.session;
}

export async function signInWithGoogle(): Promise<Session | null> {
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
    throw new Error("Kunne ikke starte Google-innlogging.");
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
      params.error_description || "Google-innloggingen ble avbrutt.",
    );
  }

  if (params.code) {
    const exchanged = await supabase.auth.exchangeCodeForSession(params.code);
    if (exchanged.error) throw exchanged.error;
    return exchanged.data.session;
  }

  if (params.access_token && params.refresh_token) {
    const sessionRes = await supabase.auth.setSession({
      access_token: params.access_token,
      refresh_token: params.refresh_token,
    });
    if (sessionRes.error) throw sessionRes.error;
    return sessionRes.data.session;
  }

  throw new Error("Mottok ingen gyldig innloggingskode fra Google.");
}

export async function sendEmailOtp(rawEmail: string): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    throw new Error("Skriv inn en gyldig e-postadresse.");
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
    throw new Error("Skriv inn den 6-sifrede koden fra e-posten.");
  }
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "email",
  });
  if (error) throw error;
  return data.session;
}

export function getAuthProviderLabel(session: Session | null): string {
  const provider = session?.user.app_metadata?.provider;
  if (provider === "apple") return "Apple";
  if (provider === "google") return "Google";
  if (provider === "email") return "E-post";
  return "Konto";
}

export function getUserDisplayName(session: Session | null): string {
  const metadata = session?.user.user_metadata || {};
  const combinedName = [metadata.given_name, metadata.family_name]
    .filter(Boolean)
    .join(" ")
    .trim();
  return (
    metadata.full_name ||
    metadata.name ||
    combinedName ||
    session?.user.email ||
    "Overs-bruker"
  );
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function deleteCurrentAccount(): Promise<void> {
  const { error } = await supabase.rpc("delete_current_account");
  if (error) throw error;
  await supabase.auth.signOut({ scope: "local" });
}
