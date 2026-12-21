import { DocPage } from "@/components/site/DocPage";
import type { NativeRouteProps } from "./registry";

export function RefundPage({ content, config }: NativeRouteProps) {
  return <DocPage content={content} config={config} />;
}
