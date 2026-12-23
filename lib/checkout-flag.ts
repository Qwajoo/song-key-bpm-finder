// Single source of truth for whether online checkout is open.
// CLOSED: Waffo store review requires the site not to present online checkout
// as open (owner decision, site memory mofk86). Flip to true once the review
// passes and the site switches to live payments — every paid control
// (checkout links, billing portal) branches on this one flag.
export const CHECKOUT_OPEN = false;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Billing management opens when online checkout opens — nothing is charged yet.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
