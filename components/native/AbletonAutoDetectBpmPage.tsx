import type { ReactNode } from "react";

import { HeroTool, Section, Points, Faq, Closing } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import { KeyBpmFinder } from "@/components/native/KeyBpmFinder";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// /ableton-auto-detect-bpm/ — tool_adjacent guide: the same analyzer as the
// home finder, framed for cross-checking a clip Live has already analysed.
// The approved copy in content/ableton-auto-detect-bpm.json renders verbatim;
// its inline markdown links ([text](/path/)) become anchors, words untouched.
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

export function AbletonAutoDetectBpmPage({ content, config }: NativeRouteProps) {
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
                <p className="kb-page-ctas"><a className="kb-action-link" href="/ableton-find-bpm-of-clip/">Ableton: find the BPM of a clip and verify it</a> <a className="kb-action-link" href="/rekordbox-key-detection/">rekordbox key detection and harmonic mixing</a></p>
<Closing
          id="closing"
          title="Cross-check the clip before you mix it"
          line="Let Live detect, tap along to sanity-check the grid, then drag the exported clip through the finder above for the whole-file BPM and the key."
          action={
            <>
              <a className="kb-action-link" href="#tool">
                Analyze a clip now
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
