"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Cards, inline } from "@/components/Layout";

// /camelot-wheel/ — the two 12-item galleries ("The wheel, code by code" and
// "Complete code table"). The copy promises click-to-copy in Camelot and Open
// Key notation, so each card renders its copy verbatim plus four small copy
// buttons (nA, nB, nd, nm); equal-width Cards, quiet "Copied" feedback.

const CODES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copy = useCallback((value: string) => {
    const done = () => {
      setCopied(value);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), 1800);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(value).then(done, done);
    } else {
      const area = document.createElement("textarea");
      area.value = value;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
      } catch {
        /* the value stays selectable in the card */
      }
      area.remove();
      done();
    }
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return { copied, copy };
}

function CopyCode({ value, copied, onCopy }: { value: string; copied: boolean; onCopy: (value: string) => void }) {
  return (
    <button
      type="button"
      className="kb-code-copy"
      data-copied={copied ? "" : undefined}
      aria-label={`Copy ${value}`}
      onClick={() => onCopy(value)}
    >
      <span aria-hidden="true">{value}</span>
      <span className="kb-code-copy-state">{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

/** The wheel-chart gallery: one card per position, its copy verbatim. */
export function CamelotWheelCards({
  items,
}: {
  items: ReadonlyArray<{ title?: string; body?: string }>;
}) {
  const { copied, copy } = useCopy();
  return (
    <Cards>
      {items.map((item, index) => {
        const n = CODES[index];
        return (
          <article key={n} className="kb-code-card">
            {item.title ? <strong className="ss-point-title">{inline(item.title)}</strong> : null}
            {item.body ? <span>{inline(item.body)}</span> : null}
            {n ? (
              <div className="kb-code-row" role="group" aria-label={`Copy position ${n} codes`}>
                {[`${n}A`, `${n}B`, `${n}d`, `${n}m`].map((value) => (
                  <CopyCode key={value} value={value} copied={copied === value} onCopy={copy} />
                ))}
              </div>
            ) : null}
          </article>
        );
      })}
    </Cards>
  );
}

/** The code-table gallery: one card per relative pair, its copy verbatim. */
export function CamelotPairCards({
  items,
}: {
  items: ReadonlyArray<{ title?: string; body?: string }>;
}) {
  return (
    <Cards>
      {items.map((item, index) => (
        <article key={index} className="kb-code-card">
          {item.title ? <strong className="ss-point-title">{inline(item.title)}</strong> : null}
          {item.body ? <span>{inline(item.body)}</span> : null}
        </article>
      ))}
    </Cards>
  );
}
