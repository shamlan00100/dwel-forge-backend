// Server-only Tarabut Gateway helpers.
// Never imported from client code — file name suffix .server.ts is enforced.

const DEFAULT_SANDBOX_BASE = "https://api.sandbox.tarabutgateway.io";

function baseUrl() {
  return (process.env.TARABUT_BASE_URL || DEFAULT_SANDBOX_BASE).replace(/\/+$/, "");
}

function requireCreds() {
  const id = process.env.TARABUT_CLIENT_ID;
  const secret = process.env.TARABUT_CLIENT_SECRET;
  if (!id || !secret) {
    throw new Error(
      "Tarabut credentials are not configured. Add TARABUT_CLIENT_ID and TARABUT_CLIENT_SECRET in project secrets.",
    );
  }
  return { id, secret };
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getAccessToken(): Promise<string> {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.token;
  }
  const { id, secret } = requireCreds();
  const res = await fetch(`${baseUrl()}/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${btoa(`${id}:${secret}`)}`,
    },
    body: new URLSearchParams({ grant_type: "client_credentials" }).toString(),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Tarabut auth failed (${res.status}): ${text.slice(0, 200)}`);
  }
  const body = (await res.json()) as { access_token: string; expires_in?: number };
  const ttl = (body.expires_in ?? 600) * 1000;
  cachedToken = { token: body.access_token, expiresAt: Date.now() + ttl };
  return body.access_token;
}

async function tarabutFetch(path: string, init: RequestInit = {}) {
  const token = await getAccessToken();
  const res = await fetch(`${baseUrl()}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // non-JSON response
  }
  if (!res.ok) {
    throw new Error(`Tarabut ${path} failed (${res.status}): ${text.slice(0, 300)}`);
  }
  return json as Record<string, unknown> | null;
}

export type TarabutInitiatedPayment = {
  paymentId: string;
  authUrl: string;
  status: string;
};

export async function createTarabutPayment(input: {
  amount: number;
  currency: string;
  reference: string;
  description: string;
  creditorIban: string;
  creditorName: string;
  redirectUri: string;
}): Promise<TarabutInitiatedPayment> {
  const body = {
    amount: { value: input.amount.toFixed(3), currency: input.currency },
    reference: input.reference,
    description: input.description,
    creditor: { iban: input.creditorIban, name: input.creditorName },
    redirectUri: input.redirectUri,
  };
  const res = await tarabutFetch("/pis/v1/payments", {
    method: "POST",
    body: JSON.stringify(body),
  });
  const paymentId = String(res?.paymentId ?? res?.id ?? "");
  const authUrl = String(res?.authUrl ?? res?.consentUrl ?? res?.redirectUrl ?? "");
  const status = String(res?.status ?? "INITIATED");
  if (!paymentId || !authUrl) {
    throw new Error(`Tarabut response missing paymentId/authUrl: ${JSON.stringify(res).slice(0, 300)}`);
  }
  return { paymentId, authUrl, status };
}

export async function getTarabutPayment(paymentId: string) {
  const res = await tarabutFetch(`/pis/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: "GET",
  });
  return {
    paymentId,
    status: String(res?.status ?? "UNKNOWN"),
    authorizedAt:
      typeof res?.authorizedAt === "string"
        ? (res.authorizedAt as string)
        : typeof res?.statusUpdatedAt === "string"
          ? (res.statusUpdatedAt as string)
          : null,
    raw: res,
  };
}

export function verifyTarabutSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.TARABUT_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  // Tarabut signs the raw body with HMAC-SHA256 hex.
  // Use Node crypto via dynamic import so this module remains import-safe at edge build time.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHmac, timingSafeEqual } = require("crypto") as typeof import("crypto");
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(signature.replace(/^sha256=/, ""), "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Map Tarabut PIS status → our invoice status.
 * SETTLED/COMPLETED → paid; AUTHORIZED/PENDING_SETTLEMENT → submitted (awaiting settlement);
 * REJECTED/FAILED/CANCELLED → leave as-is so the tenant can retry.
 */
export function mapTarabutStatusToInvoice(status: string): "paid" | "submitted" | null {
  const s = status.toUpperCase();
  if (s === "SETTLED" || s === "COMPLETED" || s === "ACSC" || s === "ACCC") return "paid";
  if (
    s === "AUTHORIZED" ||
    s === "ACCEPTED" ||
    s === "PENDING_SETTLEMENT" ||
    s === "ACSP" ||
    s === "PDNG"
  ) {
    return "submitted";
  }
  return null;
}
