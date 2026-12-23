// Single source of truth for whether online checkout is open.
// OPEN again: live Waffo payments are active on production (live keys bound,
// tagged products and webhook registered 2026-12-22), and QA has blocked four
// rounds on the missing checkout links (B1-B5). Flipping this one flag back to
// false would hide every /api/pay checkout link again.
export const CHECKOUT_OPEN = true;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Online checkout is not open yet — nothing is charged. Planned / coming soon.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
