import { Section, Points, Faq, Cards, Closing, inline } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// /how-to-find-the-key-of-a-song/ — a content page in the camelot-wheel /
// tap-tempo family: the same header, footer, type, palette and section
// components. The approved copy in content/how-to-find-the-key-of-a-song.json
// renders verbatim via the shared inline() renderer; item galleries render as
// equal-width Cards. No tool, no upload.

function sectionPart(section: PageSection) {
  const items = section.items?.map((item) => ({
    title: item.title,
    text: inline(item.body ?? ""),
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
    </Section>
  );
}

export function HowToFindTheKeyPage({ content }: NativeRouteProps) {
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
          title="Read a key, then trust it"
          line="Find any track's key and Camelot code in the browser, check how accurate the reads are, and tap out its tempo."
          action={
            <>
              <a className="kb-action-link" href="/">
                Find a track&apos;s key and BPM
              </a>
              <a className="kb-action-link" href="/camelot-wheel/">
                Read the Camelot wheel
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
