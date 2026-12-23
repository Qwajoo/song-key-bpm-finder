// Shared legal-document composition: header, a narrow reading column, the
// approved sections in order, and the FAQ rows when the content carries them.
// One idea: a policy page reads like a document, not like a landing page —
// title, one dated line, then the sections a visitor came to check.
import type { ReactNode } from "react";

import { Faq, Points, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import type { PageContent, SiteConfig } from "@/lib/content";
import { uiStringsFor } from "@/lib/ui-strings";

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Inline markdown links only — bodies carry [text](/route/) links to the site's own pages. */
function linked(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const index = match.index ?? 0;
    if (index > last) parts.push(text.slice(last, index));
    parts.push(<a key={index} href={match[2]}>{match[1]}</a>);
    last = index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export function DocPage({ content, config }: { content: PageContent; config: SiteConfig }) {
  const ui = uiStringsFor(config.language);
  const schema = (content.schema ?? {}) as { dateModified?: unknown };
  const updated = typeof schema.dateModified === "string" ? schema.dateModified : undefined;
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <div className="ss-container kb-doc">
          <header className="kb-page-head">
            <h1>{content.h1}</h1>
            {content.heroText ? <p className="kb-page-lede">{content.heroText}</p> : null}
            {updated ? (
              <p className="kb-checkline">
                {ui.doc.updated} <time dateTime={updated}>{updated}</time>
              </p>
            ) : null}
          </header>
          {content.sections.map((section) => (
            <Section key={section.id} id={section.id} title={section.title}>
              {section.body ? <p>{linked(section.body)}</p> : null}
              {section.items?.length ? (
                <Points items={section.items.map((item) => ({ title: item.title, text: item.body }))} />
              ) : null}
              {section.steps?.length ? (
                <Points items={section.steps.map((step) => ({ title: step.title, text: step.body }))} ordered />
              ) : null}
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
                            <th scope="row">{linked(row.cells[0])}</th>
                            {row.cells.slice(1).map((cell, cellIndex) => (
                              <td key={cellIndex}>{linked(cell)}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </figure>
              ) : null}
            </Section>
          ))}
          {content.faq?.length ? (
            <Section id="faq" title={ui.doc.questions}>
              <Faq items={content.faq.map((item) => ({ question: item.question, answer: item.answer }))} />
            </Section>
          ) : null}
        </div>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
