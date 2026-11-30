import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { stripeServerConfig } from "./config";

export class StripeError extends Error {
  constructor(message: string, public status = 502) {
    super(message);
  }
}

/** Stripe's form encoding: { a: { b: [1] } } -> a[b][0]=1 */
export function formEncode(obj: unknown, prefix = "", out = new URLSearchParams()) {
  if (obj === undefined || obj === null) return out;
  if (typeof obj !== "object") {
    out.append(prefix, String(obj));
    return out;
  }
  for (const [k, v] of Array.isArray(obj) ? obj.map((v, i) => [String(i), v] as const) : Object.entries(obj)) {
    formEncode(v, prefix ? `${prefix}[${k}]` : k, out);
  }
  return out;
}

export async function stripe<T>(method: "GET" | "POST", path: string, body?: unknown, idempotencyKey?: string): Promise<T> {
  const cfg = stripeServerConfig();
  if (!cfg.ready) throw new StripeError("Stripe isn't connected yet.", 503);
  const res = await fetch(cfg.apiBase + path, {
    method,
    headers: {
      authorization: `Bearer ${cfg.secretKey}`,
      "content-type": "application/x-www-form-urlencoded",
      "stripe-version": "2024-06-20",
      ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
    },
    body: body ? formEncode(body).toString() : undefined,
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) {
    console.error("[stripe]", res.status, data.error?.message);
    throw new StripeError("The payment page couldn't be opened. Please try again.", res.status >= 500 ? 502 : 400);
  }
  return data;
}

/** Verify a Stripe-Signature header (v1 scheme, 5-minute tolerance). */
export function verifyStripeSignature(payload: string, header: string | null, secret: string, now = Date.now()) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=", 2) as [string, string]));
  const t = Number(parts.t);
  if (!Number.isFinite(t) || Math.abs(now / 1000 - t) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return header
    .split(",")
    .filter((kv) => kv.startsWith("v1="))
    .some((kv) => {
      const sig = Buffer.from(kv.slice(3), "hex");
      const exp = Buffer.from(expected, "hex");
      return sig.length === exp.length && timingSafeEqual(sig, exp);
    });
}
