import { HeroTool, Section, Points, Faq, Closing } from "@/components/Layout";
import { siteConfig } from "@/lib/site-config";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { AdSlot } from "@/components/site/AdSlot";
import { MusicTempoChanger } from "@/components/native/TempoChanger";
import { uiStringsFor } from "@/lib/ui-strings";
import { pageLastUpdated } from "@/lib/content";
import type { PageSection } from "@/lib/content";
import type { NativeRouteProps } from "@/components/native/registry";

// /music-tempo-changer/ — the tempo changer is the page: H1 + tool first, the
// last-updated marker under it, then how to change tempo and what the numbers
// mean in the main column, the FAQ in the sticky aside, and ways back to the
// tool, the hub and the sibling tools.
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

export function MusicTempoChangerPage({ content, config }: NativeRouteProps) {
  const ui = uiStringsFor(config.language);
  const faq = content.faq ?? [];
  const main = content.sections.filter((section) => section.id !== "faq");
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <HeroTool id="tempo-tool" title={content.h1} intro={content.heroText}>
          <MusicTempoChanger />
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
        <Section title="Change the tempo here, check the key on the hub">
          <p>
            Change the tempo first, then load the exported WAV in our{" "}
            <a href="/">song key and BPM finder</a> — the detected key and its Camelot code should read
            exactly the same as before, because this tool moves time and never pitch.
          </p>
          <p>
            Need a tempo you can tap out rather than change? The{" "}
            <a href="/tap-tempo/">tap tempo BPM counter</a> measures a playing song's BPM in eight taps,
            which is a quick way to sanity-check the detected BPM here.
          </p>
          <p>
            If you want speed and pitch to move together instead — a turntable or tape-style change — use
            the <a href="/bpm-changer/">pitch and BPM changer</a>, and re-check the key afterwards since
            that one does transpose.
          </p>
        </Section>
        <Closing
          id="closing"
          title="Set the tempo, keep the key"
          line="Speed a song up or slow it down in your browser, hear the new BPM before you export, and verify the key never moved."
          action={
            <>
              <a className="kb-action-link" href="#tempo-tool">Change a tempo now</a>
              <a className="kb-action-link" href="/">Open the key and BPM finder</a>
              <a className="kb-action-link" href="/tap-tempo/">Tap a tempo to check the BPM</a>
              <a className="kb-action-link" href="/bpm-changer/">Pitch and BPM changer</a>
            </>
          }
        />
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
