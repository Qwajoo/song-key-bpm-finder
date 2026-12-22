// The Camelot wheel: codes 1–12 on the A (easy-going) and B (energetic)
// rings. Harmonic neighbours sit one step either side on the same ring,
// across the ring at the same number, and one ring-step away at ±1.
import type { LibraryEntry } from "./library";

export type CamelotCode = { n: number; letter: "A" | "B" };

export function parseCamelot(code: string): CamelotCode | null {
  const match = /^(\d{1,2})([AB])$/.exec(code.trim().toUpperCase());
  if (!match) return null;
  const n = Number(match[1]);
  if (n < 1 || n > 12) return null;
  return { n, letter: match[2] as "A" | "B" };
}

function camelotValue(code: CamelotCode): number {
  return code.n * 2 + (code.letter === "B" ? 1 : 0);
}

export function camelotCompare(a: string, b: string): number {
  const ca = parseCamelot(a);
  const cb = parseCamelot(b);
  if (ca && cb) return camelotValue(ca) - camelotValue(cb);
  if (ca) return -1;
  if (cb) return 1;
  return a.localeCompare(b);
}

export function camelotOrder(entries: LibraryEntry[]): LibraryEntry[] {
  return [...entries].sort((a, b) => camelotCompare(a.camelot, b.camelot) || a.name.localeCompare(b.name));
}

// Ordered nearest-first: across the ring (same number), one step either
// side on the same ring, then one step either side across the ring.
export function compatibleCodes(code: string): string[] {
  const parsed = parseCamelot(code);
  if (!parsed) return [];
  const step = (delta: number) => ((parsed.n - 1 + delta + 12) % 12) + 1;
  const other = parsed.letter === "A" ? "B" : "A";
  return [
    `${parsed.n}${other}`,
    `${step(-1)}${parsed.letter}`,
    `${step(1)}${parsed.letter}`,
    `${step(-1)}${other}`,
    `${step(1)}${other}`,
  ];
}

// "What mixes next": library tracks whose Camelot code sits next to this
// one on the wheel, nearest first.
export function nextTracks(entry: LibraryEntry, library: LibraryEntry[]): LibraryEntry[] {
  const compatible = compatibleCodes(entry.camelot);
  return library
    .filter((candidate) => candidate.id !== entry.id)
    .filter((candidate) => compatible.includes(candidate.camelot.toUpperCase()))
    .sort((a, b) => compatible.indexOf(a.camelot.toUpperCase()) - compatible.indexOf(b.camelot.toUpperCase()));
}
