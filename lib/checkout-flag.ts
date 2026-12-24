// Single source of truth for whether online checkout is open.
// CLOSED while the Waffo store review is pending: the owner directed that the
// whole site treats paid plans as "in preparation / coming soon" — no active
// checkout or billing-portal links anywhere, and QA must not re-open this.
// Flip to true only when the owner says the review passed.
export const CHECKOUT_OPEN = false;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Billing management opens when online checkout opens — nothing is charged yet.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
