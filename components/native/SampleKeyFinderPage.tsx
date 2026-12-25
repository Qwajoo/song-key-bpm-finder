import { ToolVariantPage } from "./ToolVariantPage";

export function SampleKeyFinderPage(props: Parameters<typeof ToolVariantPage>[0]) {
  return (
    <ToolVariantPage
      {...props}
      closing={{
        title: "Know a sample's key before you chop it",
        line: "Drop the sample in, read its key and Camelot code straight from the audio, and pitch it to fit — no tag-surfing, no guesswork.",
        links: [
          { label: "Pitch it to fit with the changer", href: "/pitch-bpm-changer/" },
          { label: "How to find a song's key", href: "/how-to-find-the-key-of-a-song/" },
        ],
      }}
    />
  );
}
