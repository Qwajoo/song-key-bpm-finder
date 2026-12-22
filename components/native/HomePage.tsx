import { HeroTool, Section, Points, Faq, Closing } from "@/components/Layout";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import { KeyBpmFinder } from "@/components/native/KeyBpmFinder";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// / — the finder is the page: H1 + tool first, the short answer under it, then
// how the reading works, a worked example and the formats in the main column,
// the free/Pro line in a sticky aside, the FAQ below, and one way back to the tool.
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
  const main = content.sections.filter((section) => section.id !== "free-vs-pro" && section.id !== "faq");
  const side = content.sections.find((section) => section.id === "free-vs-pro");
  const faqSection = content.sections.find((section) => section.id === "faq");
  const faq = content.faq ?? [];
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          <KeyBpmFinder ui={ui} />
        </HeroTool>
        <div className="ss-container kb-cols">
          <div className="kb-main">{main.map(sectionPart)}</div>
          {side ? (
            <aside className="kb-side">
              <div className="kb-sticky">
                <Section id={side.id} title={side.title} lead={side.body || undefined} className="kb-side-card">
                  {side.items ? (
                    <Points items={side.items.map((item) => ({ title: item.title, text: item.body }))} />
                  ) : null}
                </Section>
              </div>
            </aside>
          ) : null}
        </div>
        {faq.length ? (
          <Section id="faq" title={faqSection?.title ?? "Frequently asked questions"} lead={faqSection?.body || undefined}>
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
      <SiteFooter config={config} />
    </>
  );
}
