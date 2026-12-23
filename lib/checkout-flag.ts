// Single source of truth for whether online checkout is open.
// CLOSED during the Waffo store re-review, at the owner's request
// (orq_r11ymqfn1y: "优先执行这项，等着waffo切正式"): every /api/pay checkout
// link, the billing-portal "Manage billing" link and the paywall checkout CTA
// are hidden, paid plans show muted coming-soon labels and
// CHECKOUT_SOON_NOTE renders under the plans. Flip this one flag back to
// true only when Waffo switches the site to live checkout.
export const CHECKOUT_OPEN = false;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Online checkout is not open yet — nothing is charged. Planned / coming soon.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
