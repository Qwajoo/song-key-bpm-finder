import { HeroTool, Section, Points, Faq, Closing } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import { TapTempo } from "@/components/native/TapTempo";
import { uiStringsFor } from "@/lib/ui-strings";
import { pageLastUpdated } from "@/lib/content";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// /tap-tempo/ — the tap pad is the page: H1 + pad first, the one-line answer
// under it, then how to tap and why tapping works in the main column, the FAQ
// in the sticky aside, and one way back to the pad.
function sectionPart(section: PageSection) {
  const items = (section.steps ?? section.items)?.map((item) => ({ title: item.title, text: item.body }));
  return (
    <Section key={section.id} id={section.id} title={section.title} lead={section.body || undefined}>
      {items ? <Points items={items} ordered={Boolean(section.steps)} /> : null}
      {section.table ? (
        <>
          {section.table.lastCheckedAt ? (
            <p className="kb-checked">
              Checked <time dateTime={section.table.lastCheckedAt}>{section.table.lastCheckedAt}</time>
            </p>
          ) : null}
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
        </>
      ) : null}
    </Section>
  );
}

export function TapTempoPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const faq = content.faq ?? [];
  const main = content.sections.filter((section) => section.id !== "faq");
  const aside = content.sections.find((section) => section.id === "faq");
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <HeroTool id="tap-tool" title={content.h1} intro={content.heroText}>
          <TapTempo ui={ui} />
        </HeroTool>
        {pageLastUpdated(content) ? (
          <p className="kb-checked">
            {ui.doc.updated}{" "}
            <time dateTime={pageLastUpdated(content)!}>{pageLastUpdated(content)}</time>
          </p>
        ) : null}
        <div className="ss-container ss-full">
          <div className="kb-cols">
          <div className="kb-main">{main.map(sectionPart)}</div>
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
        <Section title="Checking the BPM of a YouTube song">
          <p>
            If you heard a track on YouTube and want its tempo, our guide on{" "}
            <a href="/find-bpm-of-youtube-song/">how to find the BPM of a YouTube song</a>{" "}
            walks through local-file analysis and an eight-tap check you can compare against this tap tempo tool.
          </p>
          <p>
            Comparing browser key and tempo tools? See our{" "}
            <a href="/tunebat-key-finder/">Tunebat Key Finder features and limits</a>{" "}
            and cross-check the result with local audio or tapping.
          </p>
          <p>
            Comparing key finders as well as tempo? Read our{" "}
            <a href="/tunebat-key-finder/">Tunebat Key Finder features and limits</a>{" "}
            and test an audio file locally.
          </p>
        </Section>
                <p className="kb-page-ctas"><a className="kb-action-link" href="/ableton-find-bpm-of-clip/">Ableton: find the BPM of a clip and verify it</a></p>
<Closing
          id="closing"
          title="No file, no upload — just the beat"
          line="Tap along with any playing song and read its tempo as you go."
          action={
            <>
              <a className="kb-action-link" href="#tap-tool">Tap a tempo now</a>
              <a className="kb-action-link" href="/how-to-find-the-key-of-a-song/">Find a song's key</a>
              <a className="kb-action-link" href="/find-bpm-of-youtube-song/">How to find the BPM of a YouTube song</a>
              <a className="kb-action-link" href="/tunebat-key-finder/">Tunebat Key Finder: features and limits</a>
            </>
          }
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
