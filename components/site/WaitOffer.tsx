"use client";

// The wait moment, in its free-first form (owner-accounts): while the site sells
// nothing, a job that runs past 15 seconds earns one quiet, dismissible card
// naming what a later Pro plans to add — a waitlist, not a paywall. No price,
// no buy control, never a modal, never anything over the tool; it never shows
// for a job that finishes quickly, and it comes back only on a new run.
import { useEffect, useRef, useState } from "react";
import { track } from "@/lib/shipsite-events";

export function WaitOffer({
  running,
  attempt,
  title,
  facts,
  note,
  dismiss,
  link,
}: {
  running: boolean;
  attempt: number;
  title: string;
  facts: readonly string[];
  note: string;
  dismiss: string;
  link: string;
}) {
  const [open, setOpen] = useState(false);
  const shownFor = useRef<number>(-1);
  const dismissedFor = useRef<number>(-1);

  useEffect(() => {
    if (!running) {
      setOpen(false);
      return;
    }
    if (shownFor.current === attempt || dismissedFor.current === attempt) return;
    const timer = window.setTimeout(() => {
      shownFor.current = attempt;
      setOpen(true);
      track("paywall_shown", { where: "processing", reason: "wait", moment: "wait" });
    }, 15000);
    return () => window.clearTimeout(timer);
  }, [running, attempt]);

  if (!running || !open || dismissedFor.current === attempt) return null;
  return (
    <aside className="kb-wait" data-shipsite-wait-offer="waitlist" aria-live="polite">
      <p className="kb-wait-title">{title}</p>
      <ul className="kb-wait-facts">
        {facts.map((fact) => (
          <li key={fact}>{fact}</li>
        ))}
      </ul>
      <p className="kb-wait-note">{note}</p>
      <a className="kb-wait-link" href="/pricing/">{link}</a>
      <button
        type="button"
        className="kb-wait-dismiss"
        onClick={() => {
          dismissedFor.current = attempt;
          setOpen(false);
        }}
      >
        {dismiss}
      </button>
    </aside>
  );
}
