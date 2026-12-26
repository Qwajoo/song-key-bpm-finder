import type { ReactNode } from "react";

import { HeroTool, Section, Points, Faq, Closing } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import { KeyBpmFinder } from "@/components/native/KeyBpmFinder";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// /accuracy/ — a tool_variant of the home finder: the same analyzer, framed for
// checking a read (confidence, candidate keys, full track) instead of making
// one. The approved copy in content/accuracy.json renders verbatim; its inline
// markdown links ([text](/path/)) become anchors, words untouched.
function copyLinks(text: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /\[([^\]]+)\]\(([^)]+)\)/g;
  let last = 0;
  let key = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push(
      <a key={`${keyPrefix}-${key++}`} href={match[2]}>
        {match[1]}
      </a>
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

function sectionPart(section: PageSection) {
  const items = (section.steps ?? section.items)?.map((item, index) => ({
    title: item.title,
    text: copyLinks(item.body, `${section.id}-${index}`),
  }));
  return (
    <Section
      key={section.id}
      id={section.id === "tool" ? "tool-notes" : section.id}
      title={section.title}
      lead={section.body ? <>{copyLinks(section.body, section.id)}</> : undefined}
    >
      {items ? <Points items={items} ordered={Boolean(section.steps)} /> : null}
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
                    <th scope="row">{row.cells[0]}</th>
                    {row.cells.slice(1).map((cell, cellIndex) => (
                      <td key={cellIndex}>{cell}</td>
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

export function AccuracyPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const faq = content.faq ?? [];
  const cta = content.ctas?.[0];
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          <KeyBpmFinder ui={ui} />
        </HeroTool>
        <div className="ss-container kb-cols">
          <div className="kb-main">{content.sections.map(sectionPart)}</div>
        </div>
        {faq.length ? (
          <Section id="faq" title="Frequently asked questions">
            <Faq items={faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
          </Section>
        ) : null}
        <AdSlot />
        <Closing
          id="closing"
          title="Judge every read on the track itself"
          line="Drop a file in, read its confidence and candidates, and confirm by ear — the read you checked is the one you can mix on."
          action={
            <>
              <a className="kb-action-link" href="#tool">
                Check a track now
              </a>
              <a className="kb-action-link" href="/how-to-find-the-key-of-a-song/">
                How to find a song&apos;s key
              </a>
              {cta ? (
                <a className="kb-action-link" href={cta.href}>
                  {cta.label}
                </a>
              ) : null}
            </>
          }
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
