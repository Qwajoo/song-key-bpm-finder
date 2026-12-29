import { Section, Points, Cards, Closing, HeroTool, inline } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import { KeyBpmFinder } from "@/components/native/KeyBpmFinder";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// /tunebat-key-finder/ — same family as /how-to-find-the-key-of-a-song/ and the
// tool-variant pages: shared header, footer, type, palette and Section parts.
// The approved copy in content/tunebat-key-finder.json renders verbatim via
// inline(); item galleries render as equal-width Cards. The existing on-device
// KeyBpmFinder sits at the top because the copy tells visitors to test their
// audio with the analyzer on this screen.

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

export function TunebatKeyFinderPage({ content }: NativeRouteProps) {
  const ui = uiStringsFor(siteConfig.language);
  const [primaryCta, secondaryCta] = content.ctas ?? [];
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          <KeyBpmFinder ui={ui} />
        </HeroTool>
        <div className="ss-container">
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
        </div>
        {content.sections.map(sectionPart)}
        <AdSlot />
        <Closing
          id="closing"
          title="Compare the read on your own file"
          line="Check a track's key, Camelot code and BPM locally in your browser, then cross-check the tempo or read the Camelot code another way."
          action={
            <>
              {primaryCta ? (
                <a className="kb-action-link" href={primaryCta.href}>
                  {primaryCta.label}
                </a>
              ) : null}
              <a className="kb-action-link" href="/camelot-key-finder/">
                Camelot key finder
              </a>
              <a className="kb-action-link" href="/sample-key-finder/">
                Sample key finder
              </a>
              <a className="kb-action-link" href="/tap-tempo/">
                Tap out a tempo
              </a>
            </>
          }
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
