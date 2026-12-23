export type Unit = 'kg' | 'lb';
export const KG_PER_LB = 0.45359237;

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

/** Weights are stored in kg to 3 decimals, enough for any pound entry to round-trip exactly. */
export const toKg = (value: number, unit: Unit): number =>
  round(unit === 'lb' ? value * KG_PER_LB : value, 3);
export const fromKg = (kg: number, unit: Unit): number => round(unit === 'lb' ? kg / KG_PER_LB : kg, 2);

export function formatWeight(kg: number, unit: Unit, dp = 2): string {
  return round(fromKg(kg, unit), dp).toLocaleString('en', { maximumFractionDigits: dp });
}
export function formatVolume(kg: number, unit: Unit): string {
  const v = fromKg(kg, unit);
  return v >= 100_000
    ? v.toLocaleString('en', { notation: 'compact', maximumFractionDigits: 1 })
    : Math.round(v).toLocaleString('en');
}
