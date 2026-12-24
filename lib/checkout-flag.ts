// Single source of truth for whether online checkout is open.
// CLOSED while Waffo store review is pending (owner decision): no checkout
// links render anywhere, paid CTAs show coming-soon labels. Flip to true only
// after Waffo approves the store and the owner switches to live payments.
export const CHECKOUT_OPEN = false;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Billing management opens when online checkout opens — nothing is charged yet.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
