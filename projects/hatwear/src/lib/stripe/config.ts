/**
 * Stripe settings, from environment variables only (set them in Vercel).
 *
 * Server-only:
 *   STRIPE_SECRET_KEY        sk_live_... (or sk_test_... while testing). Required.
 *   STRIPE_WEBHOOK_SECRET    whsec_... from the webhook endpoint. Recommended.
 *   STRIPE_TAX_RATE_ID       txr_... a tax rate created in the Stripe dashboard, added to every item
 *   STRIPE_AUTOMATIC_TAX     "1" to use Stripe Tax instead of a fixed tax rate
 *   ORDERS_WEBHOOK_URL       optional: where new paid orders are posted (Slack, Zapier, Make...)
 *   STRIPE_API_BASE          test override for a local mock server
 *
 * Public:
 *   NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY  pk_live_... Its presence switches the site to Stripe checkout.
 */
export function stripeServerConfig() {
  const secretKey = process.env.STRIPE_SECRET_KEY ?? "";
  return {
    secretKey,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
    taxRateId: process.env.STRIPE_TAX_RATE_ID ?? "",
    automaticTax: process.env.STRIPE_AUTOMATIC_TAX === "1",
    ordersWebhook: process.env.ORDERS_WEBHOOK_URL || process.env.EMBROIDERY_WEBHOOK_URL || "",
    apiBase: process.env.STRIPE_API_BASE || "https://api.stripe.com",
    ready: /^sk_(live|test)_/.test(secretKey),
  };
}

export const stripePublic = {
  enabled: !!process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  testMode: (process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "").startsWith("pk_test_"),
};
