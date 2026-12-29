import { HeroTool, Section, Points, Faq, Closing, inline } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import PitchChanger from "@/components/native/PitchChanger";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

type FinderGuide = {
  lastUpdated?: string;
  hint: string;
  sections: {
    id: string;
    title: string;
    paragraphs?: string[];
    paragraphsAfter?: string[];
    points?: { title: string; text: string }[];
    table?: { headers?: string[]; columns?: string[]; rows: (string[] | { cells: string[] })[]; caption?: string };
  }[];
};

// /pitch-bpm-changer/ — the shifter is the page: H1 + drop zone and sliders
// first, the one-line answer under it, then how to shift and the plan's limits
// in the main column, the FAQ in the sticky aside, and one way back to the tool.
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

function guideTable(table: NonNullable<FinderGuide["sections"][number]["table"]>) {
  const columns = table.headers ?? table.columns ?? [];
  const rows = table.rows.map((row) => (Array.isArray(row) ? row : row.cells));
  return (
    <div className="ss-scroll">
      <table>
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>{columns.map((column) => <th key={column} scope="col">{inline(column)}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex}>{inline(cell)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PitchBpmChangerPage({ content, config }: NativeRouteProps) {
  const guide = (content as unknown as { finderGuide?: FinderGuide }).finderGuide;
  const ui = uiStringsFor(config.language);
  const faq = content.faq ?? [];
  const main = content.sections.filter((section) => section.id !== "faq");
  const aside = content.sections.find((section) => section.id === "faq");
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <HeroTool id="pitch-tool" title={content.h1} intro={content.heroText}>
          {guide ? <p className="ss-lead">{guide.hint}</p> : null}
          <PitchChanger ui={ui} />
        </HeroTool>
        <div className="ss-container ss-full">
          <div className="kb-cols">
          <div className="kb-main">
            {main.map(sectionPart)}
            {guide ? (
              <>
                {guide.lastUpdated ? (
                  <p className="kb-checked">Last updated <time dateTime={guide.lastUpdated}>{guide.lastUpdated}</time></p>
                ) : null}
                {guide.sections.map((section) => (
                  <Section key={section.id} id={section.id} title={section.title}>
                    {section.paragraphs?.map((paragraph, i) => <p key={i}>{inline(paragraph)}</p>)}
                    {section.table ? guideTable(section.table) : null}
                    {section.points ? <Points items={section.points} /> : null}
                    {section.paragraphsAfter?.map((paragraph, i) => <p key={`after-${i}`}>{inline(paragraph)}</p>)}
                  </Section>
                ))}
              </>
            ) : null}
          </div>
          <aside className="kb-side">
            <div className="kb-sticky">
              <Section id="faq" title="Frequently asked questions" className="kb-side-card">
                <Faq items={faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
              </Section>
            </div>
          </aside>
          </div>
        </div>
        <AdSlot />
                <p className="kb-page-ctas"><a className="kb-action-link" href="/ableton-find-bpm-of-clip/">Ableton: find the BPM of a clip and verify it</a></p>
<Closing
          id="closing"
          title="Shift a key, hold a groove"
          line="Move pitch and tempo independently, hear the result, export it."
          action={<a className="kb-action-link" href="#pitch-tool">Change pitch and tempo now</a>}
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
