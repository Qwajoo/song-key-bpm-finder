// Camelot helpers and the key table. The harvested dataset in lib/datasets/keys.json holds one
// record per key (camelot-code, relative key, neighbour keys); this module wraps it with the
// computed fallbacks so a key is never shown without its code, relative and neighbours.
import { data } from "@/lib/datasets/keys";

export type KeyInfo = {
  name: string;
  camelot: string;
  relative: string;
  relativeCamelot: string;
  neighbours: string;
};

const PITCH_CLASSES = ["C", "D♭", "D", "E♭", "E", "F", "G♭", "G", "A♭", "A", "B♭", "B"];

const NOTE_PC: Record<string, number> = {
  c: 0, "c#": 1, db: 1, d: 2, "d#": 3, eb: 3, e: 4, f: 5, "f#": 6, gb: 6,
  g: 7, "g#": 8, ab: 8, a: 9, "a#": 10, bb: 10, b: 11,
};

/** Camelot code of a tonic pitch class. Majors carry B; a minor key shares its relative major's number with A. */
export function camelotOf(pc: number, major: boolean): string {
  const anchor = major ? pc : (pc + 3) % 12;
  return `${String(((7 * anchor + 7) % 12) + 1)}${major ? "B" : "A"}`;
}

export function keyNameOf(pc: number, major: boolean): string {
  return `${PITCH_CLASSES[pc] ?? "?"} ${major ? "major" : "minor"}`;
}

function normalizeName(name: string): string {
  return name.replace(/♯/g, "#").replace(/♭/g, "b").toLowerCase().trim();
}

function pcOfName(name: string): number | null {
  const tonic = normalizeName(name).replace(/\s*(major|minor)\s*$/, "");
  const pc = NOTE_PC[tonic];
  return pc === undefined ? null : pc;
}

/** The three codes that mix with a code: one number either side on the same ring, and its relative. */
export function neighbourCodes(code: string): string[] {
  const n = parseInt(code, 10) || 1;
  const letter = code.charAt(code.length - 1);
  const wrap = (x: number) => ((x - 1 + 12) % 12) + 1;
  return [`${String(wrap(n - 1))}${letter}`, `${String(wrap(n + 1))}${letter}`, `${String(n)}${letter === "A" ? "B" : "A"}`];
}

const table = new Map<string, KeyInfo>();
const nameByCode = new Map<string, string>();
for (const record of data.records) {
  const lower = normalizeName(record.name);
  if (!lower.endsWith("major") && !lower.endsWith("minor")) continue;
  const major = lower.endsWith("major");
  const code = record.fields["camelot-code"] ?? record.fields["camelot"];
  if (!code) continue;
  const pc = pcOfName(record.name);
  const relField = major ? "relative-minor" : "relative-major";
  const relCamField = major ? "relative-minor-camelot" : "relative-major-camelot";
  const relPc = pc === null ? null : major ? (pc + 9) % 12 : (pc + 3) % 12;
  table.set(lower, {
    name: record.name,
    camelot: code,
    relative: record.fields[relField] ?? (relPc === null ? "—" : keyNameOf(relPc, !major)),
    relativeCamelot: record.fields[relCamField] ?? (relPc === null ? "—" : camelotOf(relPc, !major)),
    neighbours: (record.fields["neighbour-keys"] ?? "").replace(/\s*mix well\s*$/, "").trim(),
  });
  if (!nameByCode.has(code)) nameByCode.set(code, record.name);
}

/** The dataset's record for a detected key, with computed fallbacks when the dataset lacks it. */
export function keyRecordFor(pc: number, major: boolean): KeyInfo {
  const hit = table.get(normalizeName(keyNameOf(pc, major)));
  if (hit) return hit;
  const relPc = major ? (pc + 9) % 12 : (pc + 3) % 12;
  const code = camelotOf(pc, major);
  return {
    name: keyNameOf(pc, major),
    camelot: code,
    relative: keyNameOf(relPc, !major),
    relativeCamelot: camelotOf(relPc, !major),
    neighbours: neighbourCodes(code).join(", "),
  };
}

/** A friendly key name for a Camelot code (for candidate chips); undefined when unknown. */
export function nameForCode(code: string): string | undefined {
  return nameByCode.get(code);
}

/** "7B, 8A and 9B" style text for a code, from the dataset's own wording when it has it. */
export function neighbourText(info: KeyInfo): string {
  return info.neighbours || neighbourCodes(info.camelot).join(", ");
}

/** The key a track lands in after a semitone shift (the pitch changer's changed readout). */
export function keyShifted(name: string, semitones: number): { name: string; camelot: string } | null {
  const norm = normalizeName(name).replace(/\s+/g, "");
  const m = norm.match(/^([a-g][#b]?)(major|minor)$/);
  if (!m) return null;
  const pc = NOTE_PC[m[1]];
  if (pc === undefined) return null;
  const major = m[2] === "major";
  const shifted = (((pc + semitones) % 12) + 12) % 12;
  return { name: keyNameOf(shifted, major), camelot: camelotOf(shifted, major) };
}
