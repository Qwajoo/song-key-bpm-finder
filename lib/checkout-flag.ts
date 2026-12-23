// Single source of truth for whether online checkout is open.
// OPEN: Waffo live payments are active on production (live keys bound, this
// site's own tagged products, live webhook). Flip to false only if the owner
// pauses sales again.
export const CHECKOUT_OPEN = false;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Billing management opens when online checkout opens — nothing is charged yet.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
