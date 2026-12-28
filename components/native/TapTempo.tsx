"use client";

// Tap tempo: the visitor presses the large pad (pointer, Enter, Space or T) in
// time with music around them. The last 8 taps are kept and the median interval
// settles the readout once 4 taps are in. Everything stays on the page.

import { useCallback, useEffect, useRef, useState } from "react";
import { ToolFrame } from "@/components/Layout";
import type { UiStrings } from "@/lib/ui-strings";

const WINDOW = 8;
const GAP_MS = 2000;
const MIN_TAPS = 4;

function readingOf(taps: number[]): { bpm: number; interval: number } | null {
  const deltas: number[] = [];
  for (let i = 1; i < taps.length; i++) {
    const gap = taps[i] - taps[i - 1];
    if (gap > 40 && gap < GAP_MS) deltas.push(gap);
  }
  if (taps.length < MIN_TAPS || !deltas.length) return null;
  const sorted = [...deltas].sort((a, b) => a - b);
  const mid = sorted[Math.floor(sorted.length / 2)];
  return { bpm: 60000 / mid, interval: mid };
}

export function TapTempo({ ui }: { ui: UiStrings }) {
  const [taps, setTaps] = useState<number[]>([]);
  const reading = readingOf(taps);
  const padRef = useRef<HTMLButtonElement>(null);

  const tap = useCallback(() => {
    setTaps((prev) => {
      const now = performance.now();
      const last = prev[prev.length - 1];
      const base = last !== undefined && now - last > GAP_MS ? [] : prev;
      return [...base, now].slice(-WINDOW);
    });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && target !== padRef.current) return;
      if (event.key === "t" || event.key === "T") {
        event.preventDefault();
        tap();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tap]);

  return (
    <div
      data-capability="tap-tempo-meter"
      data-operation="tool-spec"
      data-state={reading ? "result" : "idle"}
      className="kb-tap-root"
    >
      <ToolFrame
        id="tap-frame"
        label={ui.tap.label}
        state={reading ? "result" : "idle"}
        input={
          <div className="kb-tap-in">
            <button
              ref={padRef}
              type="button"
              className="kb-pad"
              aria-label={ui.tap.pad}
              data-tool-input="tap"
              onClick={tap}
            >
              <span>{ui.tap.pad}</span>
            </button>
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
                <p className="kb-tap-meta-line"><span>{ui.tap.taps}</span> <b data-tap-count>{taps.length}</b></p>
              </div>
            ) : (
              <div className="kb-empty" data-state={taps.length > 0 ? "working" : "empty"}>
                <p>{taps.length > 0 ? `${taps.length} / ${MIN_TAPS}` : ui.tap.empty}</p>
                <p className="kb-tap-meta-line"><span>{ui.tap.taps}</span> <b data-tap-count>{taps.length}</b></p>
              </div>
            )}
            <span className="kb-tap-count-num">{taps.length}</span>
            <button
              type="button"
              className="ss-secondary kb-tap-reset"
              onClick={() => setTaps([])}
              
            >
              {ui.tap.reset}
            </button>
          </div>
        }
      />
    </div>
  );
}
