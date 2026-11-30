import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/stripe/checkout";
import { money } from "@/lib/format";
import { fullAddress, mapLinks, site } from "@/content/site";
import { CheckIcon, PinIcon } from "@/components/Icons";
import { ClearBag } from "./ClearBag";

export const metadata: Metadata = { title: "Order confirmed", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function SuccessPage({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const { session_id } = await searchParams;
  const s = session_id ? await getSession(session_id) : null;
  const paid = s?.payment_status === "paid";

  if (!s || !paid) {
    return (
      <div className="shell py-20 text-center">
        <h1 className="text-[clamp(2.4rem,1.6rem+3vw,4rem)] uppercase">We couldn't confirm that payment</h1>
        <p className="mx-auto mt-4 max-w-md text-graphite">
          If you were charged, your receipt email from Stripe has the details. Call {site.phone.display} and we'll sort it out.
        </p>
        <Link href="/checkout" className="btn btn-dark mt-6">Back to checkout</Link>
      </div>
    );
  }

  const first = s.customer_details?.name?.split(" ")[0];
  return (
    <div className="navy-stage text-bone">
      <ClearBag />
      <div className="shell max-w-3xl py-16 sm:py-24">
        <span className="grid size-14 place-items-center rounded-full bg-sign text-white">
          <CheckIcon size={28} />
        </span>
        <h1 className="mt-5 text-[clamp(2.4rem,1.6rem+3vw,4rem)] uppercase" data-testid="success-title">
          You're all set{first ? `, ${first}` : ""}
        </h1>
        <p className="mt-3 text-lg text-bone/85">
          Paid {money((s.amount_total ?? 0) / 100)}. A receipt is on its way to {s.customer_details?.email ?? "your email"}.
        </p>
        <ul className="mt-8 divide-y divide-white/10 rounded-[var(--radius-card)] bg-white/5 px-5">
          {s.line_items?.data.map((li, i) => (
            <li key={i} className="flex justify-between gap-4 py-3">
              <span>{li.quantity} × {li.description}</span>
              <span className="tabular-nums">{money(li.amount_total / 100)}</span>
            </li>
          ))}
          {!!s.shipping_cost?.amount_total && (
            <li className="flex justify-between gap-4 py-3 text-steel">
              <span>Shipping</span>
              <span className="tabular-nums">{money(s.shipping_cost.amount_total / 100)}</span>
            </li>
          )}
          {!!s.total_details?.amount_tax && (
            <li className="flex justify-between gap-4 py-3 text-steel">
              <span>Sales tax</span>
              <span className="tabular-nums">{money(s.total_details.amount_tax / 100)}</span>
            </li>
          )}
        </ul>
        {s.metadata?.fulfillment === "ship" ? (
          <div className="mt-8 rounded-[var(--radius-card)] bg-white/5 p-5" data-testid="ship-to">
            <p className="font-display text-xl font-black uppercase">Shipping to</p>
            <p className="mt-1 text-bone/85">
              {[s.shipping_details?.name, s.shipping_details?.address?.line1, s.shipping_details?.address?.line2, [s.shipping_details?.address?.city, s.shipping_details?.address?.state, s.shipping_details?.address?.postal_code].filter(Boolean).join(" ")].filter(Boolean).join(", ")}
            </p>
            <p className="mt-2 text-bone/85">HatWear ships from Stockton and emails you when it's on the way.</p>
          </div>
        ) : (
          <div className="mt-8 rounded-[var(--radius-card)] bg-white/5 p-5">
            <p className="font-display text-xl font-black uppercase">Pick up in store</p>
            <p className="mt-1 text-bone/85">{fullAddress}. HatWear will contact you when your order is ready. Bring your receipt email.</p>
            <a href={mapLinks.google} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-ghost-light mt-4">
              <PinIcon size={18} /> Directions
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
