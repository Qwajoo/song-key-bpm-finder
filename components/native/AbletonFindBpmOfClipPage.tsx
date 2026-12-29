import { Section, Faq, Cards, Closing, inline } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// /ableton-find-bpm-of-clip/ — a content guide in the
// /how-to-find-the-key-of-a-song/ family: same header, footer, type, palette
// and section components. Approved copy in content/ableton-find-bpm-of-clip.json
// renders verbatim via the shared inline() renderer; item galleries render as
// equal-width Cards. No tool, no upload.

function safeCopy(text: string) {
  // Keep the approved anchor text while pointing at a published route.
  return text.replaceAll("](/ableton)", "](/ableton-auto-detect-bpm/)");
}

function sectionPart(section: PageSection) {
  const body = section.body ? inline(safeCopy(section.body)) : null;
  return (
    <Section
      key={section.id}
      id={section.id}
      title={section.title}
      lead={body ? <>{body}</> : undefined}
    >
      {section.items?.length ? (
        <Cards>
          {section.items.map((item, index) => (
            <article key={index} className="kb-code-card">
              {item.title ? <strong className="ss-point-title">{item.title}</strong> : null}
              <span>{inline(safeCopy(item.body ?? ""))}</span>
            </article>
          ))}
        </Cards>
      ) : null}
    </Section>
  );
}

export function AbletonFindBpmOfClipPage({ content }: NativeRouteProps) {
  const faq = content.faq ?? [];
  const [primaryCta, secondaryCta] = content.ctas ?? [];
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="ss-container">
          <header className="kb-page-head">
            <h1>{content.h1}</h1>
            {content.heroText ? <p className="kb-page-lede">{inline(safeCopy(content.heroText))}</p> : null}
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
            <div className="kb-main">
              {content.sections.map((section) => sectionPart(section))}
            </div>
            <aside className="kb-side">
              {faq.length ? (
                <Section id="faq" title="Frequently asked questions" className="kb-side-card">
                  <Faq items={faq.map((item) => ({ question: item.question, answer: inline(safeCopy(item.answer)) }))} />
                </Section>
              ) : null}
              <AdSlot />
            </aside>
          </div>
        </div>
        <Closing
          id="verify-next"
          title="Verify the clip's tempo with your own ears and file"
          line="Check the original audio in the local analyzer, confirm the pulse with tap tempo, and compare the result with the clip in Ableton."
          action={
            <>
              <a className="kb-action-link" href="/ableton-auto-detect-bpm/">Ableton auto-detect BPM</a>
              <a className="kb-action-link" href="/tap-tempo/">Tap tempo</a>
              <a className="kb-action-link" href="/bpm-changer/">BPM changer</a>
            </>
          }
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
