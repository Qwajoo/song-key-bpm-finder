import { Section } from "@/components/Layout";
import { ToolVariantPage } from "./ToolVariantPage";

export function CamelotKeyFinderPage(props: Parameters<typeof ToolVariantPage>[0]) {
  return (
    <ToolVariantPage
      {...props}
      toolHref="/"
      showLastUpdated
      afterSections={
        <Section id="tunebat-comparison" title="Compare with Tunebat's key finder">
          <p>
            Comparing browser key finders for mixing? Read our{" "}
            <a href="/tunebat-key-finder/">Tunebat Key Finder features and limits</a>{" "}
            and run a local audio check alongside this Camelot chart.
          </p>
          <p>
            Mixing tracks analyzed in Pioneer DJ software? Cross-check rekordbox readings and plan Camelot-compatible moves in our{" "}
            <a href="/rekordbox-key-detection/">rekordbox key detection and harmonic mixing guide</a>.
          </p>
        </Section>
      }
      closing={{
        title: "Get the Camelot code, then mix around it",
        line: "Drop a track in, read its key and Camelot code, and move one step on the wheel for a mix that sits — the code you checked is the one you blend on.",
        links: [
          { label: "Open the Camelot wheel", href: "/camelot-wheel/" },
          { label: "How to find a song's key", href: "/how-to-find-the-key-of-a-song/" },
          { label: "Tunebat Key Finder: features and limits", href: "/tunebat-key-finder/" },
        ],
      }}
    />
  );
}
