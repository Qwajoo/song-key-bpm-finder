import { Section } from "@/components/Layout";
import { ToolVariantPage } from "./ToolVariantPage";
import type { NativeRouteProps } from "./registry";

// /rekordbox-key-detection/ — a tool_variant page in the same family as
// /camelot-key-finder/: the shared local KeyBpmFinder above the fold, the
// approved rekordbox copy verbatim below it, contextual return links to the
// Camelot and Ableton pages, and the standard closing action back to the tool.

export function RekordboxKeyDetectionPage(props: NativeRouteProps) {
  return (
    <ToolVariantPage
      {...props}
      showLastUpdated
      afterSections={
        <Section id="related-key-tempo-tools" title="Related key and tempo tools">
          <p>
            For a deeper look at harmonic neighbors on the wheel, use the{" "}
            <a href="/camelot-key-finder/">Camelot key finder</a>. If you are
            setting a tempo grid for Ableton Live instead, read the{" "}
            <a href="/ableton-auto-detect-bpm/">
              Ableton auto detect BPM guide
            </a>{" "}
            and cross-check the reading locally here first.
          </p>
        </Section>
      }
      closing={{
        title: "Verify the key, then plan the blend",
        line: "Run a local key, BPM and Camelot reading on a track, compare it with rekordbox and mix into a compatible neighbor.",
      }}
    />
  );
}
