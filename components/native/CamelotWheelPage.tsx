import type { ReactNode } from "react";

import { Section, Points, Faq, Cards, Closing, inline } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import { CamelotPairCards, CamelotWheelCards } from "@/components/native/CamelotCodeCards";
import { CamelotWheel } from "@/components/native/CamelotWheel";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// /camelot-wheel/ — a content page in the tap-tempo family: the same header,
// footer, type, palette and section components. The approved copy in
// content/camelot-wheel.json renders verbatim; the shared inline() copy
// renderer turns its [text](/path/) links into anchors, words untouched.
// No tool, no upload.

function sectionPart(section: PageSection) {
  if (section.id === "wheel-chart") {
    return (
      <Section key={section.id} id={section.id} title={section.title} lead={section.body ? <>{inline(section.body)}</> : undefined}>
        <CamelotWheelCards items={section.items ?? []} />
      </Section>
    );
  }
  if (section.id === "code-table") {
    return (
      <Section key={section.id} id={section.id} title={section.title} lead={section.body ? <>{inline(section.body)}</> : undefined}>
        <CamelotPairCards items={section.items ?? []} />
      </Section>
    );
  }
  const items = section.items?.map((item) => ({
    title: item.title,
    text: item.body ?? "",
  }));
  const steps = section.steps?.map((step) => ({
    title: step.title,
    text: step.body ?? "",
  }));
  return (
    <Section
      key={section.id}
      id={section.id}
      title={section.title}
      lead={section.body ? <>{inline(section.body)}</> : undefined}
    >
      {items?.length ? <Points items={items} /> : null}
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

export function CamelotWheelPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config?.language ?? siteConfig.language);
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
          <section className="kb-wheel-stage" aria-label={ui.wheel.label}>
            <CamelotWheel ui={ui.wheel} />
          </section>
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
          title="Read the code, pick the next record"
          line="Find the Camelot code of a track in the browser, tap out its tempo, or check how confident a read is."
          action={
            <>
              <a className="kb-action-link" href="/">
                Find a track&apos;s key and BPM
              </a>
              <a className="kb-action-link" href="/tap-tempo/">
                Tap out a tempo
              </a>
              <a className="kb-action-link" href="/how-to-find-the-key-of-a-song/">
                How to find a song&apos;s key
              </a>
            </>
          }
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
