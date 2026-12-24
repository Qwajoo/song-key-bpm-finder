"use client";

// Tap tempo: the visitor taps the big pad (a pointer press, or T / Space with the
// keyboard) in time with the music playing around them. The pad keeps the last
// WINDOW taps, the readout settles once four are in, and the median interval
// steadies the number against one stray tap. Everything stays on the page.
// The pad is also a text field: a pasted BPM (40–300) or a list of inter-tap
// intervals in ms (50–2000 each) reads into the same readout.

import { useCallback, useRef, useState } from "react";
import { ToolFrame, PrimaryAction } from "@/components/Layout";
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

type TextReading = { bpm: number; interval: number; count: number };

/** Typed or loaded text: numbers come out of whatever surrounds them, so a pasted
 * note like "four taps at a steady 120" reads the same as a bare "120". One number
 * 40–300 is a BPM; two or more 50–2000 are inter-tap intervals in ms. */
function parseText(raw: string): TextReading | null {
  const nums = (raw.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  if (!nums.length || nums.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (nums.length === 1) {
    const [bpm] = nums;
    if (bpm < 40 || bpm > 300) return null;
    return { bpm, interval: 60000 / bpm, count: 1 };
  }
  if (nums.length < 2) return null;
  const valid = nums.filter((n) => n >= 50 && n <= 2000);
  if (valid.length !== nums.length) return null;
  const sorted = [...valid].sort((a, b) => a - b);
  const mid = sorted[Math.floor(sorted.length / 2)];
  return { bpm: 60000 / mid, interval: mid, count: valid.length };
}

export function TapTempo({ ui }: { ui: UiStrings }) {
  const [taps, setTaps] = useState<number[]>([]);
  const [text, setText] = useState("");
  const padRef = useRef<HTMLInputElement>(null);
  const fromText = parseText(text);
  const fromTaps = readingOf(taps);
  const reading = fromText
    ? { bpm: fromText.bpm, interval: fromText.interval }
    : fromTaps;
  const tapCount = fromText ? fromText.count : taps.length;
  const tap = useCallback(() => {
    setTaps((prev) => {
      const last = prev[prev.length - 1];
      const base = last !== undefined && performance.now() - last > GAP_MS ? [] : prev;
      return [...base, performance.now()].slice(-WINDOW);
    });
  }, []);

  // The primary action never greys out (P17): with nothing to analyse yet the
  // click lands on the result area, which already carries the empty hint.
  const analyse = useCallback(() => {
    padRef.current?.blur();
  }, []);

  return (
    <ToolFrame
      id="tap-tool"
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
            data-tool-input="tappad"
            value={text}
            onChange={(event) => setText(event.currentTarget.value)}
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
          <PrimaryAction onClick={analyse}>{ui.tap.analyse}</PrimaryAction>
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
                  <dd>{tapCount}</dd>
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
            onClick={() => {
              setTaps([]);
              setText("");
            }}
            disabled={taps.length === 0 && text.length === 0}
          >
            {ui.tap.reset}
          </button>
        </div>
      }
    />
  );
}
