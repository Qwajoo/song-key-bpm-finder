"use client";
// The owner's display-ad slot (free tier: 基础展示广告位).
//
// Owner decision, 2026-12-21: the site carries ad slots for the free tier, but nothing
// renders and no space is taken until the owner's AdSense account is approved and
// NEXT_PUBLIC_ADSENSE_CLIENT is set at build time. Until then this component renders
// nothing, so pages carry no ad-shaped hole.
//
// Owner monetisation, 2026-12-22: free with ads and Pro without ads run side by side —
// a signed-in Pro visitor (tier read from the site's /api/pay/plan) sees no ad slot.
import { usePlan, isPro } from "@/lib/plan";

export function AdSlot({ slot, className }: { slot?: string; className?: string }) {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
  const plan = usePlan();
  if (!client || isPro(plan)) return null;
  return (
    <div className={className ? `ad-slot ${className}` : "ad-slot"} data-ad-slot={slot ?? ""}>
      <ins
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={client}
        data-ad-slot={slot ?? ""}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
