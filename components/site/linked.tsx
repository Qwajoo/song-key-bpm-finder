// Inline rendering for the site's own copy: the frozen content files carry
// [markdown links](/target/) inside their prose, so any bare copy string goes
// through this before it is printed as text.
import type { ReactNode } from "react";

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;

export function linkedText(text: string): ReactNode {
  if (!text.includes("[")) return text;
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const index = match.index ?? 0;
    if (index > last) parts.push(text.slice(last, index));
    parts.push(
      <a key={index} href={match[2]}>{match[1]}</a>,
    );
    last = index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}
