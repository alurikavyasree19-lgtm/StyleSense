export const FREE_SHIPPING_THRESHOLD_INR = 2999;
export const STANDARD_SHIPPING_FEE_INR = 149;

export function formatInr(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `₹${Math.round(safe).toLocaleString('en-IN')}`;
}
