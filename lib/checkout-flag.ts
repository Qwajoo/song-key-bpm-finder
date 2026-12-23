// Single source of truth for whether online checkout is open.
// CLOSED: Waffo review requires every Pro/checkout mention site-wide to read
// "planned / coming soon" until online checkout actually opens. Flip this one
// flag to true (and restore nothing else) when checkout goes live.
export const CHECKOUT_OPEN = false;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Billing management opens when online checkout opens — nothing is charged yet.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
