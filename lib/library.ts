// The visitor's analysed tracks, kept on their device (localStorage).
// The site's promise is that files and results never leave the browser,
// so the library is a local store and nothing here uploads a byte.
export type LibraryEntry = {
  id: string;
  name: string;
  addedAt: number;
  keyName: string;
  camelot: string;
  bpm: number;
  confidence: number;
  durationSeconds: number;
};

const LIBRARY_KEY = "songkeyandbpm.library.v1";

export function loadLibrary(): LibraryEntry[] {
  try {
    const raw = window.localStorage.getItem(LIBRARY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is LibraryEntry =>
        typeof entry === "object" &&
        entry !== null &&
        typeof (entry as LibraryEntry).id === "string" &&
        typeof (entry as LibraryEntry).camelot === "string",
    );
  } catch {
    return [];
  }
}

export function saveLibrary(entries: LibraryEntry[]): void {
  try {
    window.localStorage.setItem(LIBRARY_KEY, JSON.stringify(entries.slice(0, 500)));
  } catch {
    /* storage full or unavailable: the session table still holds the results */
  }
}

export function entryId(name: string, bpm: number): string {
  return `${name.toLowerCase()}|${Math.round(bpm) || 0}`;
}

export function addToLibrary(entries: LibraryEntry[]): LibraryEntry[] {
  const existing = loadLibrary();
  const byId = new Map(existing.map((entry) => [entry.id, entry]));
  for (const entry of entries) byId.set(entry.id, { ...byId.get(entry.id), ...entry });
  const merged = [...byId.values()].sort((a, b) => b.addedAt - a.addedAt);
  saveLibrary(merged);
  return merged;
}
