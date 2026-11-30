import { NextResponse } from "next/server";
import { stripeServerConfig } from "@/lib/stripe/config";
import { verifyStripeSignature } from "@/lib/stripe/api";
import { money } from "@/lib/format";

export const runtime = "nodejs";

/** Stripe calls this when a checkout is paid; the store gets a message with the order. */
export async function POST(req: Request) {
  const cfg = stripeServerConfig();
  const payload = await req.text();
  if (!verifyStripeSignature(payload, req.headers.get("stripe-signature"), cfg.webhookSecret)) {
    return NextResponse.json({ message: "Invalid signature." }, { status: 400 });
  }
  let event: { type?: string; data?: { object?: Record<string, unknown> } };
  try {
    event = JSON.parse(payload);
  } catch {
    return NextResponse.json({ message: "Bad payload." }, { status: 400 });
  }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const s = event.data?.object as { id?: string; payment_status?: string; amount_total?: number; metadata?: Record<string, string>; customer_details?: { name?: string; email?: string; phone?: string }; shipping_details?: { name?: string; address?: Record<string, string | null> } };
    if (s?.payment_status === "paid" && cfg.ordersWebhook) {
      const c = s.customer_details ?? {};
      const text = [
        `New paid website order (${s.metadata?.fulfillment === "ship" ? "SHIP" : "pickup"}) · ${money((s.amount_total ?? 0) / 100)}`,
        s.metadata?.summary ?? "",
        s.shipping_details?.address
          ? `Ship to: ${s.shipping_details.name ?? c.name ?? ""}, ${["line1", "line2", "city", "state", "postal_code"].map((k) => s.shipping_details!.address![k]).filter(Boolean).join(", ")}`
          : "",
        s.metadata?.fulfillment === "ship" && s.shipping_details?.address?.state && s.shipping_details.address.state !== s.metadata?.ship_state
          ? `⚠ Customer chose ${s.metadata?.ship_state} at checkout but entered a ${s.shipping_details.address.state} address. Check the sales tax before shipping.`
          : "",
        `${c.name ?? "No name"} · ${c.phone ?? "no phone"} · ${c.email ?? "no email"}`,
        `Stripe: ${s.id}`,
      ]
        .filter(Boolean)
        .join("\n");
      try {
        await fetch(cfg.ordersWebhook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, order: { id: s.id, total: s.amount_total, summary: s.metadata?.summary, fulfillment: s.metadata?.fulfillment ?? "pickup", shipTo: s.shipping_details ?? null, customer: c } }), signal: AbortSignal.timeout(8000) });
      } catch (e) {
        console.error("[stripe] order notification failed", e);
      }
    }
  }
  return NextResponse.json({ received: true });
}
