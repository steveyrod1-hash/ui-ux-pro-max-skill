/** Fitted hat size chart from the store (head circumference for each hat size). */
export const FITTED_SIZE_CHART: { size: string; inches: string; cm: number }[] = [
  { size: "6 1/2", inches: "20 3/4", cm: 52 },
  { size: "6 5/8", inches: "21 1/8", cm: 53 },
  { size: "6 3/4", inches: "21 1/2", cm: 54 },
  { size: "6 7/8", inches: "21 7/8", cm: 55 },
  { size: "7", inches: "22 1/4", cm: 56 },
  { size: "7 1/8", inches: "22 5/8", cm: 57 },
  { size: "7 1/4", inches: "23", cm: 58 },
  { size: "7 3/8", inches: "23 1/2", cm: 59 },
  { size: "7 1/2", inches: "23 7/8", cm: 60 },
  { size: "7 5/8", inches: "24 1/4", cm: 61 },
  { size: "7 3/4", inches: "24 5/8", cm: 62 },
  { size: "7 7/8", inches: "25", cm: 63 },
  { size: "8", inches: "25 1/2", cm: 64 },
  { size: "8 1/8", inches: "25 7/8", cm: 65 },
  { size: "8 1/4", inches: "26 1/4", cm: 66 },
];

export function chartFor(size: string) {
  return FITTED_SIZE_CHART.find((r) => r.size === size);
}

/** Nearest fitted size for a head measurement in cm (rounds up between sizes). */
export function sizeForCm(cm: number) {
  if (!Number.isFinite(cm) || cm <= 0) return undefined;
  return FITTED_SIZE_CHART.find((r) => r.cm >= cm - 0.1) ?? FITTED_SIZE_CHART[FITTED_SIZE_CHART.length - 1];
}

export function sizeRangeLabel(sizes: string[]) {
  if (sizes.length === 1) return sizes[0];
  return `${sizes[0]} to ${sizes[sizes.length - 1]}`;
}
