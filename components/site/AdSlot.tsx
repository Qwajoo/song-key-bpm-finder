// The owner's display-ad slot (free tier: 基础展示广告位).
//
// Owner decision, 2026-12-21: the site carries ad slots for the free tier, but nothing
// renders and no space is taken until the owner's AdSense account is approved and
// NEXT_PUBLIC_ADSENSE_CLIENT is set at build time. Until then this component renders
// nothing, so pages carry no ad-shaped hole.
export function AdSlot({ slot, className }: { slot?: string; className?: string }) {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
  if (!client) return null;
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
