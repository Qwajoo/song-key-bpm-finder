// Single source of truth for whether online checkout is open.
// Checkout is live: Waffo test and live keys are bound, the store products
// (pro $3.99/mo, pro-annual $39/yr, pro-lifetime $49 once) exist and the
// webhook is registered, so every tier's checkout link and the billing-portal
// "Manage billing" link render. If the owner ever needs checkout closed
// again (a store re-review, a sales pause), flipping this one flag back to
// false re-hides the links and shows the coming-soon labels.
export const CHECKOUT_OPEN = true;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Online checkout is not open yet — nothing is charged. Planned / coming soon.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
