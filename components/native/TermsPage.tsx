import { DocPage } from "@/components/site/DocPage";
import type { NativeRouteProps } from "./registry";

export function TermsPage({ content, config }: NativeRouteProps) {
  return <DocPage content={content} config={config} />;
}
