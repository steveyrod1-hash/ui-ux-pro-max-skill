import { NextResponse } from "next/server";
import { stripeServerConfig } from "@/lib/stripe/config";
import { StripeError } from "@/lib/stripe/api";
import { createCheckout, type CartLineInput } from "@/lib/stripe/checkout";
import { clientIp, rateLimiter } from "@/lib/rate-limit";
import { site } from "@/content/site";

export const runtime = "nodejs";
const limited = rateLimiter(10, 15 * 60_000);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Creates a Stripe Checkout page for the bag and returns its URL. */
export async function POST(req: Request) {
  if (!stripeServerConfig().ready) return NextResponse.json({ message: "Online checkout isn't connected yet." }, { status: 503 });
  if (limited(clientIp(req))) return NextResponse.json({ message: `Too many checkout attempts. Please wait a few minutes or call ${site.phone.display}.` }, { status: 429 });
  let body: { lines?: CartLineInput[]; idempotencyKey?: string; fulfillment?: string; shipState?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ message: "The request could not be read." }, { status: 400 });
  }
  if (typeof body.idempotencyKey !== "string" || !UUID.test(body.idempotencyKey)) return NextResponse.json({ message: "The request could not be read." }, { status: 400 });
  try {
    return NextResponse.json(await createCheckout(body.lines ?? [], body.idempotencyKey, body.fulfillment === "ship" ? "ship" : "pickup", String(body.shipState ?? "").toUpperCase()));
  } catch (e) {
    if (e instanceof StripeError) return NextResponse.json({ message: e.message }, { status: e.status });
    console.error("[stripe] checkout failed", e);
    return NextResponse.json({ message: `Something went wrong. Nothing was charged. Please try again or call ${site.phone.display}.` }, { status: 500 });
  }
}
