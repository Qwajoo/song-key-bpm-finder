// Single source of truth for whether online checkout is open.
// CLOSED: the Waffo store review is still pending (owner, 2026-12-24). Sales
// stay off: no checkout or billing-portal links anywhere. Flip to true ONLY
// when the owner says the Waffo review has passed.
export const CHECKOUT_OPEN = false;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Billing management opens when online checkout opens — nothing is charged yet.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
