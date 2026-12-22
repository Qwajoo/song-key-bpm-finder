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
      <SiteHeader language={config.language} />
      <main id="main">
        <div className="ss-container">
          <header className="kb-page-head">
            <h1>{content.h1}</h1>
            <p className="kb-page-lede">{linkedText(content.heroText)}</p>
          </header>
          <div className="kb-contact-panel">
            <ContactForm ui={ui} />
          </div>
          {content.sections.map((section) => (
            <Section key={section.id} id={section.id} title={section.title} lead={section.body}>
              {section.items?.length ? <Points items={section.items} /> : null}
            </Section>
          ))}
        </div>
      </main>
      <SiteFooter language={config.language} />
    </>
  );
}
