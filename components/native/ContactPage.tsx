// Contact page: the form is the page's job, so it sits where the eye lands —
// first screen, in the site's panel — with the approved guidance below it.
import { Points, Section } from "@/components/Layout";
import { SiteFooter, SiteHeader } from "@/components/site/SiteChrome";
import { uiStringsFor } from "@/lib/ui-strings";
import { linkedText } from "@/components/site/linked";
import type { NativeRouteProps } from "./registry";
import { ContactForm } from "./ContactForm";

export function ContactPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  return (
    <>
      <SiteHeader config={config} />
      <main id="main">
        <div className="ss-lines">
          <div className="ss-container">
            <header className="kb-page-head">
              <h1>{content.h1}</h1>
              <p className="kb-page-lede">{linkedText(content.heroText)}</p>
            </header>
            <div className="kb-contact-panel">
              <ContactForm ui={ui} />
            </div>
          </div>
        </div>
        {content.sections.map((section) => (
          <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
            {section.items?.length ? <Points items={section.items.map((item) => ({ title: item.title, text: item.body }))} /> : null}
          </Section>
        ))}
      </main>
      <SiteFooter config={config} />
    </>
  );
}
