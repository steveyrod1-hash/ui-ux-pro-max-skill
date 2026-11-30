"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/store";
import { money, plural } from "@/lib/format";
import { ProductMedia } from "@/components/ProductMedia";
import { stripePublic } from "@/lib/stripe/config";
import { fullAddress, mapLinks, shipping, site } from "@/content/site";

/** Review the bag, then hand off to Stripe's secure payment page. */
export function StripeCheckout() {
  const { lines, subtotal, count, hydrated, remove } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [canceled, setCanceled] = useState(false);
  const [fulfillment, setFulfillment] = useState<"pickup" | "ship">("pickup");
  const canShip = !!shipping.flatRate;
  const [shipState, setShipState] = useState("");
  const key = useRef<string>("");
  useEffect(() => setCanceled(new URLSearchParams(window.location.search).has("canceled")), []);

  const preview = lines.filter((l) => l.product.source !== "owner" && l.product.source !== "clover");

  const pay = async () => {
    setBusy(true);
    setError("");
    key.current ||= crypto.randomUUID();
    try {
      const res = await fetch("/api/checkout/stripe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idempotencyKey: key.current, fulfillment, shipState, lines: lines.map((l) => ({ productId: l.productId, colorId: l.colorId, size: l.size, qty: l.qty })) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.message || "Something went wrong. Nothing was charged.");
      window.location.assign(data.url);
    } catch (e) {
      key.current = ""; // the bag may change before the next try
      setError(e instanceof Error ? e.message : "Something went wrong. Nothing was charged.");
      setBusy(false);
    }
  };

  if (!hydrated) return <div className="shell py-20"><div className="h-64 animate-pulse bg-felt" aria-busy="true" /></div>;
  if (lines.length === 0) {
    return (
      <div className="shell py-20 text-center">
        <title>Checkout | HatWear Stockton</title>
        <h1 className="text-5xl uppercase">Your bag is empty</h1>
        <Link href="/snapbacks" className="btn btn-dark mt-6">Shop snapbacks</Link>
      </div>
    );
  }

  return (
    <div className="shell pb-24 pt-10 sm:pt-14">
      <title>Checkout | HatWear Stockton</title>
      <h1 className="text-[clamp(2.4rem,1.4rem+4vw,4.6rem)] uppercase">Checkout</h1>
      {stripePublic.testMode && (
        <p className="mt-4 rounded-[var(--radius-btn)] bg-warn/10 px-4 py-3 text-sm font-semibold text-warn" role="note">
          Test mode: no real card is charged. Use Stripe's test card 4242 4242 4242 4242.
        </p>
      )}
      {canceled && (
        <p className="mt-4 rounded-[var(--radius-btn)] bg-felt px-4 py-3 text-sm" role="status">
          Payment canceled. Nothing was charged; your bag is still here.
        </p>
      )}

      <div className="mt-8 grid gap-10 lg:grid-cols-[1.4fr_1fr] lg:gap-14">
        <section aria-labelledby="items-title">
          <h2 id="items-title" className="text-3xl uppercase">{plural(count, "item")}</h2>
          <ul className="mt-4 border-t-2 border-ink">
            {lines.map((l) => {
              const isPreview = preview.includes(l);
              return (
                <li key={l.key} className="flex gap-4 border-b border-ink/15 py-4">
                  <span className="size-20 shrink-0 overflow-hidden rounded-lg bg-felt">
                    <ProductMedia product={l.product} colorId={l.colorId} className="size-full" shadow={false} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{l.product.name}</p>
                    <p className="text-sm text-stone">
                      {l.colorName !== "Team colours" ? `${l.colorName} · ` : ""}
                      {l.size} · Qty {l.qty}
                    </p>
                    {isPreview && (
                      <p className="mt-1 text-sm font-semibold text-sign-deep">
                        Preview item, not sold online.{" "}
                        <button type="button" onClick={() => remove(l.key)} className="underline">
                          Remove
                        </button>
                      </p>
                    )}
                  </div>
                  <p className="font-semibold tabular-nums">{money(l.lineTotal)}</p>
                </li>
              );
            })}
          </ul>
        </section>

        <aside className="h-fit rounded-[var(--radius-card)] bg-chalk p-6 ring-1 ring-ink/8" aria-labelledby="sum-title">
          <h2 id="sum-title" className="text-3xl uppercase">Summary</h2>
          <dl className="mt-4 space-y-2">
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd className="font-semibold tabular-nums" data-testid="subtotal">{money(subtotal)}</dd>
            </div>
            <div className="flex justify-between text-stone">
              <dt>Sales tax</dt>
              <dd>Added on the payment page</dd>
            </div>
            <div className="flex justify-between">
              <dt>{fulfillment === "ship" ? "Shipping" : "Pickup"}</dt>
              <dd className="font-semibold tabular-nums">{fulfillment === "ship" ? money(shipping.flatRate ?? 0) : "Free, in store"}</dd>
            </div>
            <div className="flex justify-between border-t border-ink/15 pt-2">
              <dt className="font-semibold">Before tax</dt>
              <dd className="font-semibold tabular-nums">{money(subtotal + (fulfillment === "ship" ? shipping.flatRate ?? 0 : 0))}</dd>
            </div>
          </dl>
          {canShip && (
            <fieldset className="mt-5" data-testid="fulfillment">
              <legend className="text-sm font-semibold">How do you want it?</legend>
              <div className="mt-2 grid gap-2">
                {([
                  ["ship", `Ship it · ${money(shipping.flatRate ?? 0)}`, `US only, ${shipping.estimate.min}–${shipping.estimate.max} business days after it ships.`],
                  ["pickup", "Pick up in store · Free", "Sherwood Place, Stockton."],
                ] as const).map(([v, t, d]) => (
                  <label key={v} className={`flex cursor-pointer gap-3 rounded-[var(--radius-btn)] border-[1.5px] p-3 ${fulfillment === v ? "border-ink bg-white" : "border-ink/20"}`}>
                    <input type="radio" name="fulfillment" value={v} checked={fulfillment === v} onChange={() => setFulfillment(v)} className="mt-1 accent-[var(--color-sign)]" />
                    <span>
                      <span className="block font-semibold">{t}</span>
                      <span className="block text-sm text-stone">{d}</span>
                    </span>
                  </label>
                ))}
              </div>
              {fulfillment === "ship" && (
                <label className="mt-3 block text-sm font-semibold">
                  Shipping to which state?
                  <select value={shipState} onChange={(e) => setShipState(e.target.value)} className="field mt-1" data-testid="ship-state">
                    <option value="">Choose a state</option>
                    {shipping.states.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
              )}
            </fieldset>
          )}
          <p className="mt-3 text-sm text-stone">
            {fulfillment === "ship" ? (
              `You'll enter your full address on the payment page. Sales tax applies to orders shipped within ${shipping.taxState}.`
            ) : (
              <>
                Pick up at {fullAddress} (
                <a href={mapLinks.google} target="_blank" rel="noopener noreferrer" className="link">
                  directions
                </a>
                ). HatWear contacts you when your order is ready.
              </>
            )}
          </p>
          <button type="button" onClick={pay} disabled={busy || preview.length > 0 || (fulfillment === "ship" && !shipState)} className="btn btn-primary btn-lg mt-6 w-full" data-testid="pay">
            {busy ? "Opening secure payment…" : "Continue to payment"}
          </button>
          <p className="mt-3 text-center text-xs text-stone">
            Secure payment by Stripe: card, Apple Pay or Google Pay.
          </p>
          {preview.length > 0 && <p className="mt-3 text-sm font-semibold text-sign-deep">Remove preview items to check out.</p>}
          {error && (
            <p role="alert" className="mt-3 text-sm font-semibold text-sign-deep">
              {error}
            </p>
          )}
          <p className="mt-4 text-sm text-stone">
            Questions? Call <a href={`tel:${site.phone.tel}`} className="link font-semibold text-ink">{site.phone.display}</a>.
          </p>
        </aside>
      </div>
    </div>
  );
}
