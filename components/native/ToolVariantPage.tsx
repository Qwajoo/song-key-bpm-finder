import type { ReactNode } from "react";

import { HeroTool, Section, Points, Faq, Closing } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import { KeyBpmFinder } from "@/components/native/KeyBpmFinder";
import { uiStringsFor } from "@/lib/ui-strings";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// Shared composition for the tool_variant pages (/bpm-finder/,
// /camelot-key-finder/, /sample-key-finder/): the same on-device analyzer
// framed for the page's own job, the approved copy verbatim below it, then the
// FAQ and a closing action back to the tool.

export function copyLinks(text: string, keyPrefix: string): ReactNode[] {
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

export type ToolVariantClosing = {
  title: string;
  line: string;
  links?: { label: string; href: string }[];
};

export function ToolVariantPage({
  content,
  closing,
  toolHref,
  afterSections,
  showLastUpdated = false,
}: NativeRouteProps & { closing?: ToolVariantClosing; toolHref?: string; afterSections?: ReactNode; showLastUpdated?: boolean }) {
  const fallbackClosing: ToolVariantClosing = {
    title: "Put it to work on your own track",
    line: "The finder on this page reads the whole song in your browser — nothing uploads.",
  };
  const resolved = closing ?? fallbackClosing;
  const ui = uiStringsFor(siteConfig.language);
  const updated = siteConfig.routes.find((route) => route.title === content.title)?.lastModified
    ?? siteConfig.routes.find((route) => route.path === "/camelot-key-finder/")?.lastModified;
  const faq = content.faq ?? [];
  const cta = content.ctas?.[0];
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <HeroTool id="tool" title={content.h1} intro={content.heroText}>
          {toolHref ? (
            <p>
              <a className="ss-primary" href={toolHref}>
                Open the key and BPM finder
              </a>
            </p>
          ) : (
            <KeyBpmFinder ui={ui} />
          )}
        </HeroTool>
        {showLastUpdated && updated ? (
          <p className="kb-checked">
            {ui.doc.updated} <time dateTime={updated}>{updated}</time>
          </p>
        ) : null}
        {content.sections.map(sectionPart)}
        {afterSections}
        {faq.length ? (
          <Section id="faq" title="Frequently asked questions">
            <Faq items={faq.map((entry) => ({ question: entry.question, answer: entry.answer }))} />
          </Section>
        ) : null}
        <AdSlot />
        <Closing
          id="closing"
          title={resolved.title}
          line={resolved.line}
          action={
            <>
              <a className="kb-action-link" href={toolHref ?? "#tool"}>
                {toolHref ? "Open the key and BPM finder" : cta?.label ?? "Open the finder"}
              </a>
              {(resolved.links ?? []).map((link) => (
                <a key={link.href} className="kb-action-link" href={link.href}>
                  {link.label}
                </a>
              ))}
            </>
          }
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
