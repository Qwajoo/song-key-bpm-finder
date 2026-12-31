import { HeroTool, Section, Points, Faq, Closing } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import { KeyBpmFinder } from "@/components/native/KeyBpmFinder";
import { TapTempo } from "@/components/native/TapTempo";
import BatchAnalyzer from "@/components/native/BatchAnalyzer";
import PitchChanger from "@/components/native/PitchChanger";
import { uiStringsFor } from "@/lib/ui-strings";
import { pageLastUpdated } from "@/lib/content";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// / — the finder is the page: H1 + tool first, the short answer under it, then
// how the reading works, a worked example and the formats in the main column,
// the FAQ below, and one way back to the tool.
/** The page's own last-updated date (schema.dateModified), shown as a marker line under the tool. */
const lastUpdated = pageLastUpdated;

function sectionPart(section: PageSection) {
  const items = (section.steps ?? section.items)?.map((item) => ({ title: item.title, text: item.body }));
  return (
    <Section key={section.id} id={section.id === "tool" ? "tool-notes" : section.id} title={section.title} lead={section.body || undefined}>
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
  const updated = lastUpdated(content) ?? siteConfig.routes.find((route) => route.path === "/")?.lastModified;
  const main = content.sections.filter(
    (section) => section.id !== "free-vs-pro" && section.id !== "faq"
  );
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
        <Section id="tap-tool" title="Tap the tempo yourself">
          <TapTempo ui={ui} />
        </Section>
        <Section id="batch-tool" title="Single-file analysis today; batch analysis and exports coming soon">
          <BatchAnalyzer ui={ui} />
        </Section>
        <Section id="pitch-tool" title="Change pitch and BPM">
          <PitchChanger ui={ui} omitSharedHints />
        </Section>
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
