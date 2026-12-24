import { HeroTool, Section, Points, Faq, Closing, Plans, PlanCard, inline } from "@/components/Layout";
import { planAction } from "@/components/PlanCheckoutAction";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import { KeyBpmFinder } from "@/components/native/KeyBpmFinder";
import { uiStringsFor } from "@/lib/ui-strings";
import { pageLastUpdated } from "@/lib/content";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// / — the finder is the page: H1 + tool first, the short answer under it, then
// how the reading works, a worked example and the formats in the main column,
// the free/Pro plans as a full-width card grid, the FAQ below, and one way back to the tool.
/** One plan feature per bullet: the section's body split at its commas, keeping every word. */
function featureList(body: string): string[] {
  const guarded = body.replace("CSV, Rekordbox and Serato", "CSV@Rekordbox@Serato");
  return guarded
    .split(/,\s*/)
    .map((part) => {
      const sentence = part.replace(/^and\s+/, "").replace(/\.$/, "").trim();
      return sentence.replace("CSV@Rekordbox@Serato", "CSV, Rekordbox and Serato").replace(/^./, (ch) => ch.toUpperCase());
    })
    .filter(Boolean);
}

/** A plan card's price: the amount prominent, the billing words smaller beside it ("$3.99" + "a month or $39 a year"). */
function priceParts(title: string): { name: string; price: string; period?: string } {
  const at = title.lastIndexOf(", ");
  if (at < 0) return { name: title, price: "$0" };
  const name = title.slice(0, at);
  const match = title.slice(at + 2).match(/^(\$\d[\d.]*)\s+(.*)$/);
  return match ? { name, price: match[1], period: match[2] } : { name, price: title.slice(at + 2) };
}

/** The page's own last-updated date (schema.dateModified), shown as a marker line under the tool. */
const lastUpdated = pageLastUpdated;

function sectionPart(section: PageSection) {
  const items = (section.steps ?? section.items)?.map((item) => ({ title: item.title, text: item.body }));
  return (
    <Section key={section.id} id={section.id} title={section.title} lead={section.body || undefined}>
      {items ? <Points items={items} ordered={Boolean(section.steps)} /> : null}
      {section.table ? (
        <>
          {section.table.lastCheckedAt ? (
            <p className="kb-checked">
              Checked <time dateTime={section.table.lastCheckedAt}>{section.table.lastCheckedAt}</time>
            </p>
          ) : null}
          <div className="ss-scroll">
            <table>
              {section.table.caption ? <caption>{section.table.caption}</caption> : null}
              <thead>
                <tr>
                  {section.table.columns.map((column) => (
                    <th key={column} scope="col">{column}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {section.table.rows.map((row, index) => (
                  <tr key={index}>
                    {row.cells.map((cell, cellIndex) => (
                      <td key={cellIndex}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </Section>
  );
}

export function HomePage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const updated = lastUpdated(content);
  const main = content.sections.filter(
    (section) => section.id !== "free-vs-pro" && section.id !== "faq"
  );
  const side = content.sections.find((section) => section.id === "free-vs-pro");
  const faqSection = content.sections.find((section) => section.id === "faq");
  const faq = content.faq ?? [];
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          <KeyBpmFinder ui={ui} />
        </HeroTool>
        {updated ? (
          <p className="kb-checked">
            {ui.doc.updated} <time dateTime={updated}>{updated}</time>
          </p>
        ) : null}
        {main.map(sectionPart)}
        {side ? (
          <Section id={side.id} title={side.title} lead={side.body || undefined}>
            <Plans>
              {side.items?.slice(0, 3).map((item) => {
                const { name, price, period } = priceParts(item.title);
                // Each paid plan's one action is its checkout link (the same helper the pricing page uses).
                const tier = name === "Pro" ? "pro" : name === "Pro Lifetime" ? "pro-lifetime" : null;
                return (
                  <PlanCard
                    key={item.title}
                    name={name}
                    price={price}
                    period={period}
                    features={featureList(item.body)}
                    featured={name === "Pro"}
                    action={tier === "pro"
                      ? planAction("pro", "Get Pro", "Get Pro — $3.99/month")
                      : tier === "pro-lifetime"
                        ? planAction("pro-lifetime", "Get Lifetime", "Get Lifetime — $49 once")
                        : undefined}
                  />
                );
              })}
            </Plans>
            {side.items?.[3] ? (
              <p className="kb-plan-more">
                {/* "See the plans" is the link itself — it must not read as a dead button. */}
                <a href="/pricing/">{side.items[3].title}</a> {inline(side.items[3].body)}
              </p>
            ) : null}
          </Section>
        ) : null}
        {faq.length ? (
          <Section id="faq" title={faqSection?.title || "Frequently asked questions"}>
            <Faq items={faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
          </Section>
        ) : null}
        <AdSlot />
        <Closing
          id="closing"
          title="Key and BPM, straight from the file"
          line="Everything runs on your device — drop a track and the reading is yours in seconds."
          action={<a className="kb-action-link" href="#tool">Analyse a track now</a>}
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
