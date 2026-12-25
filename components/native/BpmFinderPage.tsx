import { ToolVariantPage } from "./ToolVariantPage";

export function BpmFinderPage(props: Parameters<typeof ToolVariantPage>[0]) {
  return (
    <ToolVariantPage
      {...props}
      closing={{
        title: "Read the tempo before you plan the set",
        line: "Drop a file in, get its BPM with a confidence read, and confirm it by tapping along — the number you build on is the one your ear checked.",
        links: [{ label: "How accurate is detection?", href: "/accuracy/" }],
      }}
    />
  );
}
