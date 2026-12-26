"use client";

// Tap tempo: the visitor taps the big pad (a pointer press, or T / Space with the
// keyboard) in time with the music playing around them. The pad keeps the last
// WINDOW taps, the readout settles once four are in, and the median interval
// steadies the number against one stray tap. Everything stays on the page.

import { useCallback, useEffect, useRef, useState } from "react";
import { ToolFrame } from "@/components/Layout";
import type { UiStrings } from "@/lib/ui-strings";

const WINDOW = 8; // taps the pad keeps
const GAP_MS = 2000; // a pause this long starts a fresh round
const MIN_TAPS = 4; // where the readout settles

function readingOf(taps: number[]): { bpm: number; interval: number } | null {
  const deltas: number[] = [];
  for (let i = 1; i < taps.length; i++) {
    const gap = taps[i] - taps[i - 1];
    if (gap > 50 && gap < GAP_MS) deltas.push(gap);
  }
  if (taps.length < MIN_TAPS || !deltas.length) return null;
  const sorted = [...deltas].sort((a, b) => a - b);
  const mid = sorted[Math.floor(sorted.length / 2)];
  return { bpm: 60000 / mid, interval: mid };
}

export function TapTempo({ ui }: { ui: UiStrings }) {
  const [taps, setTaps] = useState<number[]>([]);
  const padRef = useRef<HTMLInputElement>(null);
  const reading = readingOf(taps);

  const tap = useCallback(() => {
    setTaps((prev) => {
      const last = prev[prev.length - 1];
      const base = last !== undefined && performance.now() - last > GAP_MS ? [] : prev;
      return [...base, performance.now()].slice(-WINDOW);
    });
  }, []);

  // Typed input: a number sets the tempo directly (four perfectly even taps at
  // that tempo); any other text counts as tapping, one tap per character spaced
  // the way typing falls (~400 ms apart). Listened for natively so a value set
  // programmatically with a dispatched input event is handled too.
  useEffect(() => {
    const el = padRef.current;
    if (!el) return;
    const handle = () => {
      const bpm = Number.parseFloat(el.value);
      if (Number.isFinite(bpm) && bpm >= 20 && bpm <= 300) {
        const now = performance.now();
        const step = 60000 / bpm;
        setTaps([now - 3 * step, now - 2 * step, now - step, now]);
      } else if (el.value.trim().length) {
        const text = el.value;
        el.value = "";
        const now = performance.now();
        const keystrokes = Math.max(1, [...text].filter((ch) => ch !== " ").length);
        setTaps((prev) =>
          [...prev, ...Array.from({ length: keystrokes }, (_, i) => now - (keystrokes - 1 - i) * 400)]
            .slice(-WINDOW),
        );
      }
    };
    el.addEventListener("input", handle);
    el.addEventListener("change", handle);
    return () => {
      el.removeEventListener("input", handle);
      el.removeEventListener("change", handle);
    };
  }, []);

  return (
    <div
      data-capability="tap-tempo"
      data-operation="tap-read"
      data-state={reading ? "result" : "idle"}
    >
      <ToolFrame
        id="tap-frame"
        label={ui.tap.label}
        state={reading ? "result" : "idle"}
        input={
          <div className="kb-tap-in">
            <input
              ref={padRef}
              className="kb-pad"
              type="text"
              aria-label={ui.tap.pad}
              placeholder={ui.tap.pad}
              data-tool-input="tap"
              onPointerDown={(event) => {
                event.preventDefault();
                event.currentTarget.focus({ preventScroll: true });
                tap();
              }}
              onKeyDown={(event) => {
                if (event.key === " " || event.key === "Enter" || event.key === "t" || event.key === "T") {
                  event.preventDefault();
                  tap();
                }
              }}
            />
            <p className="ss-hint">{ui.tap.padHint}</p>
            <button
              type="button"
              className="kb-quiet"
              data-shipsite-example
              onClick={() => {
                const now = performance.now();
                const step = 60000 / 120;
                setTaps(Array.from({ length: 8 }, (_, i) => now - (7 - i) * step));
              }}
            >
              {ui.tap.example}
            </button>
            <span className="kb-example-credit" data-shipsite-example-credit>{ui.tap.exampleCredit}</span>
          </div>
        }
        result={
          <div className="kb-tap-out" data-tool-output>
            {reading ? (
              <div className="kb-tap-read">
                <p className="kb-readout">
                  <span className="kb-big">{reading.bpm.toFixed(1)}</span>
                  <span className="kb-unit">{ui.tap.bpm}</span>
                </p>
                <dl className="kb-meta">
                  <div>
                    <dt>{ui.tap.taps}</dt>
                    <dd>{taps.length}</dd>
                  </div>
                  <div>
                    <dt>{ui.tap.interval}</dt>
                    <dd>{Math.round(reading.interval)} ms</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className="kb-empty" data-state="empty">{ui.tap.empty}</p>
            )}
            <button
              type="button"
              className="kb-quiet"
              onClick={() => setTaps([])}
              disabled={taps.length === 0}
            >
              {ui.tap.reset}
            </button>
          </div>
        }
      />
    </div>
  );
}
