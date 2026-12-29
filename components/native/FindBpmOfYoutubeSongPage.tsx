import { Section, Points, Faq, Cards, Closing, inline } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// /find-bpm-of-youtube-song/ — a content guide in the
// how-to-find-the-key-of-a-song family: the same header, footer, type, palette
// and section components. The approved copy in
// content/find-bpm-of-youtube-song.json renders verbatim via inline(); item
// galleries render as equal-width Cards. No tool, no upload.

function sectionPart(section: PageSection) {
  const items = section.items?.map((item) => ({
    title: item.title,
    text: inline(item.body ?? ""),
  }));
  const steps = section.steps?.map((step) => ({
    title: step.title,
    text: inline(step.body ?? ""),
  }));
  return (
    <Section
      key={section.id}
      id={section.id}
      title={section.title}
      lead={section.body ? <>{inline(section.body)}</> : undefined}
    >
      {items?.length ? (
        <Cards>
          {items.map((item, index) => (
            <article key={index} className="kb-code-card">
              {item.title ? <strong className="ss-point-title">{item.title}</strong> : null}
              <span>{item.text}</span>
            </article>
          ))}
        </Cards>
      ) : null}
      {steps?.length ? <Points items={steps} ordered /> : null}
      {section.table ? (
        <figure className="kb-table">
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
                  <tr key={row.recordKey ?? index}>
                    <th scope="row">{inline(row.cells[0] ?? "")}</th>
                    {row.cells.slice(1).map((cell, cellIndex) => (
                      <td key={cellIndex}>{inline(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </figure>
      ) : null}
    </Section>
  );
}

export function FindBpmOfYoutubeSongPage({ content }: NativeRouteProps) {
  const faq = content.faq ?? [];
  const [primaryCta, secondaryCta] = content.ctas ?? [];
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="ss-container">
          <header className="kb-page-head">
            <h1>{content.h1}</h1>
            {content.heroText ? <p className="kb-page-lede">{inline(content.heroText)}</p> : null}
            <p className="kb-page-ctas">
              {primaryCta ? (
                <a className="kb-action-link" href={primaryCta.href}>
                  {primaryCta.label}
                </a>
              ) : null}
              {secondaryCta ? (
                <a className="kb-action-link" href={secondaryCta.href}>
                  {secondaryCta.label}
                </a>
              ) : null}
            </p>
          </header>
          <div className="kb-cols">
            <div className="kb-main">{content.sections.map(sectionPart)}</div>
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
        <Closing
          id="closing"
          title="Check the tempo, then mix or produce"
          line="Verify a YouTube song’s tempo locally, then confirm borderline readings with eight taps or look up its musical key."
          action={
            <>
              {secondaryCta ? (
                <a className="kb-action-link" href={secondaryCta.href}>
                  {secondaryCta.label}
                </a>
              ) : null}
              <a className="kb-action-link" href="/how-to-find-the-key-of-a-song/">
                How to find the key of a song
              </a>
            </>
          }
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
