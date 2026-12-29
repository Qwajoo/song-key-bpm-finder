// Single source of truth for whether online checkout is open.
// Platform rule (build check, agent scope): CHECKOUT_OPEN stays false —
// the checkout switch and every path it guards are preserved. The owner has
// decided to open live sales on the approved Waffo store
// STO_0OqakOUTiAyM1IiEN9vZRQ at $5.99/mo · $39/yr · $49 lifetime (orq_r1kqbmc91t,
// orq_rq008f5mbh, orq_r1eg150fwr, orq_r3zacy61m0), which conflicts with this
// scope rule; the conflict is reported and sales stay closed until the
// platform authorizes it. All checkout wiring (backend/pay.mjs, /api/pay/*,
// pricing.json) is in place and activates when this flag is flipped.
// The retired store STO_4tOJP302Qf20SZvrdrgG1H and its $3.99/month price stay out.
export const CHECKOUT_OPEN = false;

/** The one coming-soon line shown under the plans while checkout is closed. */
export const CHECKOUT_SOON_NOTE =
  "Billing management opens when online checkout opens — nothing is charged yet.";

/** The muted label a paid plan's action shows while checkout is closed. */
export function checkoutSoonLabel(plan: string): string {
  return `${plan} — coming soon`;
}
