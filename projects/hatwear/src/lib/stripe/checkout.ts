import "server-only";
import { getProductById, unitsFor } from "@/lib/catalog";
import { priceFor } from "@/lib/deals";
import { productHref } from "@/lib/owner-products";
import { fullAddress, shipping, site } from "@/content/site";
import { stripe, StripeError } from "./api";
import { stripeServerConfig } from "./config";

export type CartLineInput = { productId: string; colorId: string; size: string; qty: number };

export interface CheckoutSession {
  id: string;
  url: string | null;
  payment_status: "paid" | "unpaid" | "no_payment_required";
  status: "open" | "complete" | "expired";
  amount_subtotal: number | null;
  amount_total: number | null;
  total_details?: { amount_tax?: number } | null;
  customer_details?: { name?: string | null; email?: string | null; phone?: string | null } | null;
  shipping_details?: { name?: string | null; address?: { line1?: string | null; line2?: string | null; city?: string | null; state?: string | null; postal_code?: string | null } | null } | null;
  shipping_cost?: { amount_total?: number } | null;
  metadata?: Record<string, string>;
  line_items?: { data: { description: string; quantity: number; amount_total: number }[] };
}

/** Validate the bag against the catalog and build Stripe line items with server-side prices. */
export function resolveLines(input: CartLineInput[]) {
  if (!Array.isArray(input) || input.length === 0) throw new StripeError("Your bag is empty.", 400);
  if (input.length > 30) throw new StripeError("That's too many different items for one order. Please call the store.", 400);
  return input.map((l) => {
    const product = getProductById(String(l.productId));
    const qty = Math.floor(Number(l.qty));
    if (!product || !(qty >= 1)) throw new StripeError("An item in your bag is no longer available. Please remove it and try again.", 409);
    if (product.source !== "owner" && product.source !== "clover")
      throw new StripeError(`${product.name} is a preview item and isn't sold online. Remove it from your bag to check out.`, 409);
    if (product.priceOnRequest) throw new StripeError(`${product.name} doesn't have an online price yet. Ask the store about it.`, 409);
    const color = product.colorways.find((c) => c.id === l.colorId);
    if (!color || !product.sizes.includes(l.size)) throw new StripeError(`Please choose ${product.name} again.`, 409);
    const units = unitsFor(product, color.id, l.size);
    if (units < qty) throw new StripeError(units ? `Only ${units} of ${product.name} can be ordered online.` : `${product.name} is sold out online.`, 409);
    const unit = Math.round(priceFor(product).price * 100);
    const variant = [color.name !== "Team colours" ? color.name : "", l.size].filter(Boolean).join(", ");
    return { product, color, size: l.size, qty, unit, label: `${product.name}${variant ? ` (${variant})` : ""}` };
  });
}

export type Fulfillment = "pickup" | "ship";

export async function createCheckout(input: CartLineInput[], idempotencyKey: string, fulfillment: Fulfillment = "pickup", shipState = "") {
  const ship = fulfillment === "ship";
  if (ship && !shipping.states.includes(shipState)) throw new StripeError("Choose the state you're shipping to.", 400);
  // Pickup is a California sale: always taxed. Shipped orders: taxed only when shipped within the tax state.
  const taxed = !ship || shipState === shipping.taxState;
  if (ship && !shipping.flatRate) throw new StripeError("Shipping isn't available yet. Please choose store pickup.", 400);
  const cfg = stripeServerConfig();
  const lines = resolveLines(input);
  const summary = lines.map((l) => `${l.qty}x ${l.label}`).join("; ");
  const image = (src?: string) => (src ? [src.startsWith("http") ? src : `${site.url}${src}`] : undefined);
  const session = await stripe<CheckoutSession>(
    "POST",
    "/v1/checkout/sessions",
    {
      mode: "payment",
      success_url: `${site.url}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site.url}/checkout?canceled=1`,
      billing_address_collection: "auto",
      phone_number_collection: { enabled: true },
      line_items: lines.map((l) => ({
        quantity: l.qty,
        price_data: {
          currency: "usd",
          unit_amount: l.unit,
          product_data: {
            name: l.label,
            images: image(l.product.images?.[l.color.id]?.[0]?.src),
            metadata: { product_id: l.product.id, size: l.size, color: l.color.id, url: `${site.url}${productHref(l.product)}` },
          },
          ...(cfg.automaticTax ? { tax_behavior: "exclusive" } : {}),
        },
        ...(cfg.taxRateId && !cfg.automaticTax && taxed ? { tax_rates: [cfg.taxRateId] } : {}),
      })),
      ...(cfg.automaticTax ? { automatic_tax: { enabled: true } } : {}),
      ...(ship
        ? {
            shipping_address_collection: { allowed_countries: shipping.countries },
            shipping_options: [
              {
                shipping_rate_data: {
                  type: "fixed_amount",
                  display_name: shipping.label,
                  fixed_amount: { amount: Math.round((shipping.flatRate ?? 0) * 100), currency: "usd" },
                  ...(cfg.automaticTax ? { tax_behavior: "exclusive" } : {}),
                  delivery_estimate: { minimum: { unit: "business_day", value: shipping.estimate.min }, maximum: { unit: "business_day", value: shipping.estimate.max } },
                },
              },
            ],
            custom_text: { submit: { message: `${site.name} ships from Stockton, CA. You'll get an email when your order ships.` } },
          }
        : { custom_text: { submit: { message: `Pick up at ${site.name}, ${fullAddress}. We'll contact you when your order is ready.` } } }),
      payment_intent_data: { description: `Website order (${ship ? "ship" : "pickup"}): ${summary}`.slice(0, 1000), metadata: { fulfillment } },
      metadata: { summary: summary.slice(0, 500), fulfillment, ...(ship ? { ship_state: shipState } : {}) },
    },
    idempotencyKey,
  );
  if (!session.url) throw new StripeError("The payment page couldn't be opened. Please try again.");
  return { url: session.url, id: session.id };
}

export async function getSession(id: string) {
  if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(id)) return null;
  try {
    return await stripe<CheckoutSession>("GET", `/v1/checkout/sessions/${id}?expand[]=line_items`);
  } catch {
    return null;
  }
}
