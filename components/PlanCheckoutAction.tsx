import { CHECKOUT_OPEN, checkoutSoonLabel } from "@/lib/checkout-flag";

/**
 * A paid plan's one call to action: the site's checkout link (/api/pay/checkout?plan=…) while
 * CHECKOUT_OPEN is true (lib/checkout-flag.ts), a muted non-clickable coming-soon label while
 * checkout is closed. Shared by the pricing page and the home page's plan cards so both pages
 * always sell the same plans the same way.
 */
export function planAction(tier: string, plan: string, label: string) {
  // Checkout is not open yet: a muted, non-clickable coming-soon label instead of a checkout link.
  if (!CHECKOUT_OPEN) {
    return (
      <button type="button" disabled className="kb-soon">
        {checkoutSoonLabel(plan)}
      </button>
    );
  }
  return (
    <a
      className="ss-primary"
      href={`/api/pay/checkout?plan=${tier}`}
      data-shipsite-checkout
      data-product={tier}
      data-shipsite-cta
      data-shipsite-moment="page"
      rel="nofollow"
    >
      {label}
    </a>
  );
}
