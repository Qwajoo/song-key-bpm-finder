import { Section, Faq, Closing } from "@/components/Layout";
import { copyLinks } from "./ToolVariantPage";
import { planAction } from "@/components/PlanCheckoutAction";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import type { NativeRouteProps } from "@/components/native/registry";

// /pricing/ — the plans page. Sales are open (owner decision 2026-12-29, Waffo
// store STO_0OqakOUTiAyM1IiEN9vZRQ): each paid card carries its checkout link
// (/api/pay/checkout?plan=…) through the shared planAction so pricing and the
// home page always sell the same plans the same way.

export function PricingPage({ content }: NativeRouteProps) {
  const faq = content.faq ?? [];
  const plans = content.sections.find((section) => section.id === "plans");
  const comparison = content.sections.find((section) => section.id === "comparison");
  const trust = content.sections.find((section) => section.id === "trust");
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <Section id="tool" title={content.h1} lead={content.heroText ? <>{copyLinks(content.heroText, "hero")}</> : undefined} />
        {plans ? (
          <Section id={plans.id} title={plans.title} lead={plans.body ? <>{copyLinks(plans.body, plans.id)}</> : undefined}>
            <div className="kb-plan-grid">
              {((plans.items ?? []) as Array<{ title: string; body: string; tier?: string; ctaLabel?: string }>).map((item) => (
                <article key={item.title} className="kb-plan-card">
                  <h3 className="kb-plan-title">{item.title}</h3>
                  <p className="kb-plan-body">{copyLinks(item.body, plans.id)}</p>
                  {item.tier && item.tier !== "free" && item.ctaLabel
                    ? <div className="kb-plan-action">{planAction(item.tier, item.tier, item.ctaLabel)}</div>
                    : null}
                </article>
              ))}
            </div>
          </Section>
        ) : null}
        {comparison?.table ? (
          <Section id={comparison.id} title={comparison.title} lead={comparison.body ? <>{copyLinks(comparison.body, comparison.id)}</> : undefined}>
            <figure className="kb-table">
              <div className="ss-scroll">
                <table>
                  <caption>{comparison.table.caption}</caption>
                  <thead>
                    <tr>
                      {comparison.table.columns.map((column) => (
                        <th key={column} scope="col">{column}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.table.rows.map((row) => (
                      <tr key={row.recordKey}>
                        <th scope="row">{row.cells[0]}</th>
                        {row.cells.slice(1).map((cell, cellIndex) => (
                          <td key={cellIndex}>{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </figure>
          </Section>
        ) : null}
        {trust ? <Section id={trust.id} title={trust.title} lead={trust.body} /> : null}
        {faq.length ? (
          <Section id="faq" title="Billing questions">
            <Faq items={faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
          </Section>
        ) : null}
        <AdSlot />
        <Closing
          id="closing"
          title="Every tool is free while checkout is in preparation"
          line="Use single-file in-browser analysis, the tap pad and the pitch changer today — nothing to buy, nothing to sign up for. Whole-folder batch analysis and CSV, Rekordbox and Serato exports are planned / coming soon and not yet available to end users."
          action={
            <a className="kb-action-link" href="/">
              Use the free finder
            </a>
          }
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
