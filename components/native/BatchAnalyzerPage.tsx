import { HeroTool, Section, Points, Faq, Closing } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import BatchAnalyzer from "@/components/native/BatchAnalyzer";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// /batch-analyzer/ — the batch reader is the page: H1 + multi-file / folder
// drop zone first, then how it works and the plan's limits in the main
// column, the FAQ in the sticky aside, and one way back to the tool.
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

export function BatchAnalyzerPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const faq = content.faq ?? [];
  const main = content.sections.filter((section) => section.id !== "faq");
  const aside = content.sections.find((section) => section.id === "faq");
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <HeroTool id="batch-tool" title={content.h1} intro={content.heroText}>
          <BatchAnalyzer ui={ui} />
        </HeroTool>
        <div className="ss-container kb-cols">
          <div className="kb-main">{main.map(sectionPart)}</div>
          <aside className="kb-side">
            <div className="kb-sticky">
              <Section id="faq" title="Frequently asked questions" className="kb-side-card">
                <Faq items={faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
              </Section>
            </div>
          </aside>
        </div>
        <AdSlot />
        <Closing
          id="closing"
          title="A whole folder, one pass"
          line="Batch reads every track's key and BPM on your device, then orders the set by the Camelot wheel."
          action={<a className="kb-action-link" href="#batch-tool">Analyze a batch now</a>}
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
