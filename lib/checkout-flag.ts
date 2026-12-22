// Single source of truth for whether online checkout is open.
// Live activation, 2026-12-22: the store carries this project's tagged
// products and the live keys are bound on production, so checkout sells.
// To close checkout again (e.g. a billing pause), set CHECKOUT_OPEN to
// false — the pricing page's plan actions, the billing portal link and
// the paywall cards all key off this one flag.
export const CHECKOUT_OPEN = true;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Online checkout is not open yet — nothing is charged. Planned / coming soon.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
