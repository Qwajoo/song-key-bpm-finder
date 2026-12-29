import { Section } from "@/components/Layout";
import { ToolVariantPage } from "./ToolVariantPage";

export function SampleKeyFinderPage(props: Parameters<typeof ToolVariantPage>[0]) {
  return (
    <ToolVariantPage
      {...props}
      showLastUpdated
      afterSections={
        <Section id="tunebat-comparison" title="Compare with Tunebat's key finder">
          <p>
            Comparing browser key finders for loops? See our{" "}
            <a href="/tunebat-key-finder/">Tunebat Key Finder features and limits</a>{" "}
            and test a local sample without uploading it.
          </p>
        </Section>
      }
      closing={{
        title: "Know a sample's key before you chop it",
        line: "Drop the sample in, read its key and Camelot code straight from the audio, and pitch it to fit — no tag-surfing, no guesswork.",
        links: [
          { label: "Pitch it to fit with the changer", href: "/" },
          { label: "How to find a song's key", href: "/how-to-find-the-key-of-a-song/" },
          { label: "Tunebat Key Finder: features and limits", href: "/tunebat-key-finder/" },
        ],
      }}
    />
  );
}
