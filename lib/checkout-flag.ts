// Single source of truth for whether online checkout is open.
// CLOSED: Waffo store review is still pending (owner decision 2026-12-24, P26).
// While false, every paid CTA renders a muted "coming soon" state and legal
// copy says checkout is in preparation. Flip to true ONLY when the owner says
// the Waffo review has passed and live keys/webhook are verified.
export const CHECKOUT_OPEN = false;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Billing management opens when online checkout opens — nothing is charged yet.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
