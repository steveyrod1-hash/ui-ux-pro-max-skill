"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { getProductById, unitsFor } from "@/lib/catalog";
import { useStore } from "@/lib/store";
import { money } from "@/lib/format";
import { ONE_SIZE } from "@/data/catalog";
import { CheckIcon } from "../Icons";
import { QtyStepper } from "../CartDrawer";

/** Add-to-bag for one-size store items (classic snapbacks, team beanies). */
export function AddToBag({ productId }: { productId: string }) {
  const { add } = useStore();
  const product = getProductById(productId);
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  if (!product) return null;
  const units = unitsFor(product, product.colorways[0].id, ONE_SIZE);
  if (units === 0) return <p className="btn btn-dark w-full cursor-default opacity-60">Sold out online</p>;
  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="add-to-bag">
      <QtyStepper value={qty} max={units} onChange={(n) => setQty(Math.max(1, n))} label="Quantity" size="md" />
      <button
        type="button"
        className="btn btn-primary btn-lg relative min-w-0 flex-1 overflow-hidden"
        onClick={() => {
          add({ productId, colorId: product.colorways[0].id, size: ONE_SIZE, qty });
          setAdded(true);
          setTimeout(() => setAdded(false), 1800);
        }}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={added ? "a" : "b"} initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -18, opacity: 0 }} transition={{ duration: 0.18 }} className="inline-flex items-center gap-2 whitespace-nowrap">
            {added ? (
              <>
                <CheckIcon size={20} /> Added
              </>
            ) : (
              `Add to bag · ${money(product.price * qty)}`
            )}
          </motion.span>
        </AnimatePresence>
      </button>
    </div>
  );
}
