// Single source of truth for whether online checkout is open.
// Closed while Waffo reviews the store: the backend payment code, products
// and webhook stay wired, and reopening checkout remains this one flag.
// While it is false the pricing page's plan actions render muted
// coming-soon labels, the checkout links and the billing-portal
// "Manage billing" link are hidden, and the paywall shows a notice.
export const CHECKOUT_OPEN = false;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Online checkout is not open yet — nothing is charged. Planned / coming soon.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
