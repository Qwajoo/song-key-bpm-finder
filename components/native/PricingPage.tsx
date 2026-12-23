// Pricing: the conventional pricing page — plans side by side with the
// monthly/yearly switch, the two contract tables with their check dates,
// billing questions, and the close back to the free tool. Each paid tier's
// action is its checkout link (/api/pay/checkout?plan=…) only while
// CHECKOUT_OPEN is true (lib/checkout-flag.ts); while checkout is closed it
// is a muted coming-soon label and no /api/pay link renders on the page.
import { Closing, Faq, PlanCard, Plans, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { planAction } from "@/components/PlanCheckoutAction";
import type { PageSection, PageTable } from "@/lib/content";
import { CHECKOUT_OPEN, CHECKOUT_SOON_NOTE } from "@/lib/checkout-flag";
import { uiStringsFor } from "@/lib/ui-strings";
import { SampleExport } from "./SampleExport";
import { linkedText } from "@/components/site/linked";
import type { NativeRouteProps } from "./registry";

function DataTable({ table, checkedLabel }: { table: PageTable; checkedLabel: string }) {
  return (
    <figure className="kb-table">
      <div className="ss-scroll">
        <table>
          {table.caption ? <caption>{table.caption}</caption> : null}
          <thead>
            <tr>
              {table.columns.map((column) => (
                <th key={column} scope="col">{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, index) => (
              <tr key={row.recordKey ?? index}>
                <th scope="row">{row.cells[0]}</th>
                {row.cells.slice(1).map((cell, cellIndex) => (
                  <td key={cellIndex}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.lastCheckedAt ? (
        <figcaption className="kb-checkline">
          {checkedLabel} <time dateTime={table.lastCheckedAt}>{table.lastCheckedAt}</time>
        </figcaption>
      ) : null}
    </figure>
  );
}

export function PricingPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const faq = (content.faq ?? []).map((entry) => ({ question: entry.question, answer: entry.answer }));
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <div className="ss-lines">
          <div className="ss-container">
            <header className="kb-page-head">
              <h1>{content.h1}</h1>
              <p className="kb-page-lede">{linkedText(content.heroText)}</p>
            </header>
          </div>
        </div>
          {content.sections.map((section: PageSection) => {
            if (section.id === "plans") {
              return (
                <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                  <Plans
                    periods={{ month: ui.pricing.periodMonth, year: ui.pricing.periodYear, label: ui.pricing.periodsLabel }}
                  >
                    <PlanCard
                      name={section.items?.[0]?.title ?? "Free"}
                      price="$0"
                      period={ui.pricing.periodForever}
                      terms={ui.pricing.freeTerms}
                      features={ui.pricing.freeFeatures}
                      action={<a className="ss-secondary" href="/">{ui.pricing.freeAction}</a>}
                    />
                    <PlanCard
                      featured
                      billing="month"
                      name={section.items?.[1]?.title ?? "Pro monthly"}
                      price="$3.99"
                      period={ui.pricing.proPeriodMonth}
                      terms={ui.pricing.proTermsMonthly}
                      features={ui.pricing.proFeatures}
                      action={planAction("pro", "Get Pro", "Get Pro — $3.99/month")}
                    />
                    <PlanCard
                      featured
                      billing="year"
                      name={section.items?.[2]?.title ?? "Pro yearly"}
                      price="$3.25"
                      period={ui.pricing.proPeriodMonth}
                      terms={ui.pricing.proTermsYearly}
                      features={ui.pricing.yearlyFeatures}
                      action={planAction("pro-annual", "Get Pro", "Get Pro — $39/year")}
                    />
                    <PlanCard
                      name={section.items?.[3]?.title ?? "Pro Lifetime"}
                      price="$49"
                      period={ui.pricing.periodOnce}
                      terms={ui.pricing.proTermsLifetime}
                      features={ui.pricing.lifetimeFeatures}
                      action={planAction("pro-lifetime", "Get Lifetime", "Get Lifetime — $49 once")}
                    />
                  </Plans>
                  {/* Billing toggle feedback for browsers without :has(): keeps the wrap's
                      data-period on the checked radio (globals.css attribute fallbacks key on
                      it) and names the switch as a radiogroup. Inline so it answers the click
                      before hydration; the platform's radios stay the only state. */}
                  <script
                    dangerouslySetInnerHTML={{
                      __html: "(function(){for(var ws=document.querySelectorAll('.ss-plans-wrap'),i=0;i<ws.length;i++)(function(w){var f=w.querySelector('.ss-plan-periods');if(!f||w.dataset.periodBound)return;w.dataset.periodBound='1';f.setAttribute('role','radiogroup');var s=function(){var c=w.querySelector('input[name=ss-billing]:checked');if(c)w.dataset.period=c.value;};s();w.addEventListener('change',function(e){if(e.target&&e.target.name==='ss-billing')w.dataset.period=e.target.value;});w.addEventListener('click',function(){s();});})(ws[i]);})();",
                    }}
                  />
                  <p className="kb-plan-more" id="billing">
                    {CHECKOUT_OPEN ? (
                      <>
                        Already on Pro?{" "}
                        <a
                          href="/api/pay/portal"
                          data-shipsite-billing-portal
                          data-shipsite-moment="page"
                          rel="nofollow"
                        >
                          Manage billing — cancel or change your plan
                        </a>
                      </>
                    ) : (
                      CHECKOUT_SOON_NOTE
                    )}
                  </p>
                  {section.table ? <DataTable table={section.table} checkedLabel={ui.doc.checked} /> : null}
                </Section>
              );
            }
            if (section.id === "comparison") {
              return (
                <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                  {section.table ? <DataTable table={section.table} checkedLabel={ui.doc.checked} /> : null}
                </Section>
              );
            }
            if (section.id === "example") {
              return (
                <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                  <SampleExport note={ui.pricing.sampleNote} downloadLabel={ui.pricing.sampleDownload} />
                </Section>
              );
            }
            if (section.id === "faq") {
              return (
                <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
                  <Faq items={faq} />
                </Section>
              );
            }
            return (
              <Section key={section.id} id={section.id} title={section.title} lead={section.body} />
            );
          })}
          <Closing
            id="start"
            title={ui.pricing.closingTitle}
            action={<a className="ss-primary" href="/">{ui.pricing.closing}</a>}
          />
      </main>
      <SiteFooter config={config} />
    </>
  );
}
