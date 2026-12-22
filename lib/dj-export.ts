// Pro export writers — every byte is produced on the visitor's device from the
// analysis results they already hold. Nothing here touches the network.
//
//  - toCsv: plain spreadsheet export of the batch/library results
//  - toRekordboxXml: rekordbox.xml (DJ_PLAYLISTS / COLLECTION) the visitor can
//    drop next to rekordbox's own library file to import tracks, keys and BPM
//  - toSeratoCsv: Serato-shaped CSV (Name, Artist, BPM, Key, Length, Location)
//  - withId3Tags: writes ID3v2.3 TIT2 / TKEY / TBPM frames into an MP3 copy

import { track } from "@/lib/shipsite-events";

export type ExportRow = {
  fileName: string;
  title: string;
  keyName: string;
  camelot: string;
  bpm: number | null;
  confidence: number | null;
  durationSeconds: number | null;
};

export function downloadBlob(blob: Blob, name: string, format = ""): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  // Report the download from the site itself: the measurement kit also watches
  // a[download] presses, and its duplicate window sees this own report first.
  track("export", /^[a-z0-9][a-z0-9_.-]{0,19}$/i.test(format) ? { format } : {});
}

/* ------------------------------------------------------------------ CSV */

function csvField(value: string | number | null): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: ExportRow[], columns: string[]): Blob {
  const lines = [columns.map(csvField).join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.fileName,
        row.title,
        row.keyName,
        row.camelot,
        row.bpm,
        row.confidence,
        row.durationSeconds === null ? null : Math.round(row.durationSeconds),
      ]
        .map(csvField)
        .join(","),
    );
  }
  return new Blob([`\uFEFF${lines.join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" });
}

/* ------------------------------------------------------------------ Serato */

export function toSeratoCsv(rows: ExportRow[], columns: string[]): Blob {
  const lines = [columns.map(csvField).join(",")];
  for (const row of rows) {
    lines.push(
      [
        row.title,
        "",
        row.bpm === null ? "" : row.bpm.toFixed(2),
        row.keyName,
        row.durationSeconds === null ? "" : timecodeOf(row.durationSeconds),
        `file://localhost/${encodeURIComponent(row.fileName)}`,
      ]
        .map(csvField)
        .join(","),
    );
  }
  return new Blob([`\uFEFF${lines.join("\r\n")}\r\n`], { type: "text/csv;charset=utf-8" });
}

function timecodeOf(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/* ------------------------------------------------------------------ rekordbox */

function xmlEscape(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** rekordbox.xml: one COLLECTION track per row plus a playlist node holding
 *  them all. Paths are unknown in the browser, so Location points at the bare
 *  file name and rekordbox asks for the real folder on first import. */
export function toRekordboxXml(rows: ExportRow[], playlistName: string): Blob {
  const tracks = rows
    .map((row, index) => {
      const trackId = index + 1;
      const attrs = [
        `TrackID="${trackId}"`,
        `Name="${xmlEscape(row.title)}"`,
        `Artist=""`,
        `Composer=""`,
        `Album=""`,
        `Genre=""`,
        `Kind="0"`,
        `FileSize="0"`,
        `TotalTime="${row.durationSeconds === null ? 0 : Math.round(row.durationSeconds)}"`,
        `DiscNumber="0"`,
        `TrackNumber="0"`,
        `Year="0"`,
        `Bitrate="0"`,
        `SampleRate="0"`,
        `BPM="${row.bpm === null ? "" : row.bpm.toFixed(2)}"`,
        `Tonality="${xmlEscape(row.camelot || row.keyName)}"`,
        `Location="file://localhost/${encodeURIComponent(row.fileName)}"`,
      ].join(" ");
      return `    <TRACK ${attrs}/>`;
    })
    .join("\n");
  const playlist = rows
    .map((_, index) => `        <TRACK Key="${index + 1}"/>`)
    .join("\n");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<DJ_PLAYLISTS Version="1.0.0">
  <PRODUCT Name="rekordbox" Version="6.7.0" Company="AlphaTheta"/>
  <PLAYLISTS>
    <NODE Type="0" Name="ROOT" Count="1">
      <NODE Name="${xmlEscape(playlistName)}" Type="1" Key="0" Count="${rows.length}">
${playlist}
      </NODE>
    </NODE>
  </PLAYLISTS>
  <COLLECTION Count="${rows.length}">
${tracks}
  </COLLECTION>
</DJ_PLAYLISTS>
`;
  return new Blob([xml], { type: "application/xml;charset=utf-8" });
}

/* ------------------------------------------------------------------ ID3v2.3 */

function synchsafe(n: number): number[] {
  return [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f];
}

function frame(id: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(10 + payload.length);
  for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
  const size = payload.length;
  out[4] = (size >>> 24) & 0xff;
  out[5] = (size >>> 16) & 0xff;
  out[6] = (size >>> 8) & 0xff;
  out[7] = size & 0xff;
  // flag bytes stay zero; ID3v2.3 frame sizes are plain big-endian
  out.set(payload, 10);
  return out;
}

function utf16Frame(id: string, text: string): Uint8Array {
  const withBom = `\uFEFF${text}`;
  const payload = new Uint8Array(1 + withBom.length * 2);
  payload[0] = 0x01; // UTF-16 with BOM
  for (let i = 0; i < withBom.length; i++) {
    const code = withBom.charCodeAt(i);
    payload[1 + i * 2] = code & 0xff;
    payload[2 + i * 2] = (code >>> 8) & 0xff;
  }
  return frame(id, payload);
}

function latin1Frame(id: string, text: string): Uint8Array {
  const safe = text.replace(/[^\x20-\x7e]/g, "?");
  const payload = new Uint8Array(1 + safe.length);
  payload[0] = 0x00; // ISO-8859-1
  new TextEncoder().encodeInto(safe, payload.subarray(1));
  return frame(id, payload);
}

/** Byte offset just past an existing ID3v2 tag (v2.2/2.3/2.4), else 0. */
function pastExistingTag(bytes: Uint8Array): number {
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const size = ((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f);
    let start = 10 + size;
    if (bytes[5] & 0x40) {
      // extended header: v2.3 stores its size big-endian, excluding itself
      const ext = ((bytes[10] << 24) | (bytes[11] << 16) | (bytes[12] << 8) | bytes[13]) >>> 0;
      start += ext + 4;
    }
    return Math.min(start, bytes.length);
  }
  return 0;
}

/** An MP3 copy of `file` with TIT2 / TKEY / TBPM written in. The original on
 *  disk is never modified — the tagged copy only exists as this download. */
export async function withId3Tags(
  file: Blob,
  tags: { title: string; key: string; bpm: number | null },
): Promise<Blob> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const start = pastExistingTag(bytes);
  const frames: Uint8Array[] = [
    utf16Frame("TIT2", tags.title),
    latin1Frame("TKEY", tags.key),
    latin1Frame("TBPM", tags.bpm === null ? "" : String(Math.round(tags.bpm))),
  ];
  const bodyLength = frames.reduce((sum, frame) => sum + frame.length, 0);
  const header = new Uint8Array(10);
  header.set([0x49, 0x44, 0x33, 0x03, 0x00, 0x00], 0);
  header.set(synchsafe(bodyLength), 6);
  const out = new Uint8Array(header.length + bodyLength + (bytes.length - start));
  out.set(header, 0);
  let at = header.length;
  for (const one of frames) {
    out.set(one, at);
    at += one.length;
  }
  out.set(bytes.subarray(start), at);
  return new Blob([out], { type: "audio/mpeg" });
}
