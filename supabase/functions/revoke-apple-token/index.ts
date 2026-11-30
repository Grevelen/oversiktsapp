// Supabase Edge Function: revoke-apple-token
// Revokes a Sign in with Apple refresh token per Apple TN3194 / App Review Guideline 5.1.1(v)
// before the user's Supabase account is permanently deleted.
//
// Required Supabase Secrets:
//   APPLE_TEAM_ID      (10-character Apple Developer Team ID)
//   APPLE_KEY_ID       (10-character Sign in with Apple Key ID)
//   APPLE_PRIVATE_KEY  (Contents of AuthKey_<KEY_ID>.p8 — raw PEM or \n-escaped)
// Optional Secret:
//   APPLE_CLIENT_ID    (Defaults to "com.grevelen.overs")

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function base64UrlEncode(data: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < data.length; i += 1) {
    binary += String.fromCharCode(data[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function textToBase64Url(text: string): string {
  return base64UrlEncode(new TextEncoder().encode(text));
}

function pemToDer(pem: string): Uint8Array {
  const normalized = pem.replace(/\\n/g, "\n");
  const stripped = normalized
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(stripped);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function createAppleClientSecret({
  teamId,
  keyId,
  clientId,
  privateKeyPem,
}: {
  teamId: string;
  keyId: string;
  clientId: string;
  privateKeyPem: string;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "ES256", kid: keyId, typ: "JWT" };
  const payload = {
    iss: teamId,
    iat: now,
    exp: now + 300,
    aud: "https://appleid.apple.com",
    sub: clientId,
  };

  const signingInput = `${textToBase64Url(JSON.stringify(header))}.${textToBase64Url(JSON.stringify(payload))}`;
  const keyData = pemToDer(privateKeyPem);
  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    keyData,
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );

  // Web Crypto ECDSA returns IEEE P1363 (r || s, 64 bytes), which is the exact format JWS ES256 requires.
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    cryptoKey,
    new TextEncoder().encode(signingInput),
  );

  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function verifyCallerSession(authHeader: string | null): Promise<boolean> {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return false;
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !supabaseAnonKey) return false;

  const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: {
      Authorization: authHeader,
      apikey: supabaseAnonKey,
    },
  });
  return res.ok;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const isAuthenticated = await verifyCallerSession(
      req.headers.get("Authorization"),
    );
    if (!isAuthenticated) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const body = (await req.json().catch(() => null)) as {
      authorizationCode?: unknown;
    } | null;
    const authorizationCode =
      typeof body?.authorizationCode === "string"
        ? body.authorizationCode.trim()
        : "";
    if (!authorizationCode) {
      return jsonResponse({ error: "Missing authorizationCode" }, 400);
    }

    const teamId = Deno.env.get("APPLE_TEAM_ID")?.trim() || "";
    const keyId = Deno.env.get("APPLE_KEY_ID")?.trim() || "";
    const privateKeyPem = Deno.env.get("APPLE_PRIVATE_KEY")?.trim() || "";
    const clientId =
      Deno.env.get("APPLE_CLIENT_ID")?.trim() || "com.grevelen.overs";

    if (!teamId || !keyId || !privateKeyPem) {
      return jsonResponse(
        { error: "Apple revocation secrets not configured" },
        503,
      );
    }

    const clientSecret = await createAppleClientSecret({
      teamId,
      keyId,
      clientId,
      privateKeyPem,
    });

    // 1. Exchange authorizationCode for refresh_token / access_token
    const tokenParams = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code: authorizationCode,
      grant_type: "authorization_code",
    });

    const tokenRes = await fetch("https://appleid.apple.com/auth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: tokenParams.toString(),
    });

    const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
      refresh_token?: string;
      access_token?: string;
      error?: string;
    };

    if (!tokenRes.ok || (!tokenJson.refresh_token && !tokenJson.access_token)) {
      return jsonResponse(
        {
          error: tokenJson.error || "Apple token exchange failed",
        },
        502,
      );
    }

    // 2. Revoke the token at Apple
    const tokenToRevoke = tokenJson.refresh_token || tokenJson.access_token!;
    const tokenTypeHint = tokenJson.refresh_token
      ? "refresh_token"
      : "access_token";

    const revokeParams = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      token: tokenToRevoke,
      token_type_hint: tokenTypeHint,
    });

    const revokeRes = await fetch("https://appleid.apple.com/auth/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: revokeParams.toString(),
    });

    if (!revokeRes.ok) {
      const text = await revokeRes.text().catch(() => "");
      return jsonResponse(
        { error: text || "Apple revoke request failed" },
        502,
      );
    }

    return jsonResponse({ revoked: true }, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal error";
    return jsonResponse({ error: message }, 500);
  }
});
