// Single source of truth for whether online checkout is open.
// Waffo review, 2026-12: checkout is NOT open to users yet, so no page may
// present buying as available today. To open checkout later, set
// CHECKOUT_OPEN to true — the pricing page's plan actions, the billing
// portal link and the paywall cards all key off this one flag.
export const CHECKOUT_OPEN = false;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Online checkout is not open yet — nothing is charged. Planned / coming soon.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
