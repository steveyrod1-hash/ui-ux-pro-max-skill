"use client";

import { useEffect } from "react";
import { useStore } from "@/lib/store";

/** Empties the bag once, after a confirmed payment. */
export function ClearBag() {
  const { clear, hydrated } = useStore();
  useEffect(() => {
    if (hydrated) clear();
  }, [hydrated]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
