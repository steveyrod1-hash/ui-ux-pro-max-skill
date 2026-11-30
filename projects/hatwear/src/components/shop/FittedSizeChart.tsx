import Link from "next/link";
import { FITTED_SIZE_CHART } from "@/lib/sizes";
import { ArrowIcon, RulerIcon } from "../Icons";

/** Compact size chart shown on the Fitted Hats page. */
export function FittedSizeChart() {
  const first = FITTED_SIZE_CHART[0].size;
  const last = FITTED_SIZE_CHART[FITTED_SIZE_CHART.length - 1].size;
  return (
    <section className="mb-10 rounded-[var(--radius-card)] bg-felt p-4 sm:p-6" aria-labelledby="fitted-chart-title" data-testid="fitted-size-chart">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow text-stone">
            Sizes {first} to {last}
          </p>
          <h2 id="fitted-chart-title" className="mt-1 text-[clamp(1.8rem,1.3rem+2vw,2.8rem)] uppercase">
            Fitted hat size chart
          </h2>
        </div>
        <Link href="/size-guide" className="group inline-flex min-h-11 items-center gap-2 font-semibold">
          <RulerIcon size={18} /> How to measure <ArrowIcon size={18} className="transition-transform group-hover:translate-x-1" />
        </Link>
      </div>
      <div className="-mx-4 mt-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[18rem] text-left text-[0.95rem] tabular-nums">
          <caption className="sr-only">Fitted hat sizes with head circumference in inches and centimetres</caption>
          <thead>
            <tr className="border-b-2 border-ink font-display text-sm uppercase tracking-wide">
              <th scope="col" className="py-2 pr-4">Hat size</th>
              <th scope="col" className="py-2 pr-4">Head (in)</th>
              <th scope="col" className="py-2">Head (cm)</th>
            </tr>
          </thead>
          <tbody>
            {FITTED_SIZE_CHART.map((r) => (
              <tr key={r.size} className="border-b border-ink/10 last:border-0">
                <th scope="row" className="py-2 pr-4 font-semibold">{r.size}</th>
                <td className="py-2 pr-4">{r.inches}″</td>
                <td className="py-2">{r.cm} cm</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-stone">Between two sizes? Go up. Or try them on at the store.</p>
    </section>
  );
}
