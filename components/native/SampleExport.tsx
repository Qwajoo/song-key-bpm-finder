"use client";

// A reproducible example of Pro's batch result and DJ export, filled with four
// labelled sample tracks. The download button runs the site's real CSV writer
// (lib/dj-export.ts) in the visitor's browser — no account, no upload, and the
// file they get is exactly what a Pro batch run produces. Sample data only.
import { downloadBlob, toCsv, type ExportRow } from "@/lib/dj-export";

const SAMPLE_COLUMNS = ["File", "Title", "Key", "Camelot", "BPM", "Confidence", "Length"];

// Camelot codes follow lib/camelot.ts: A minor = 8A, C major (its relative
// major) = 8B, F major = 7B, G minor = 6A.
export const SAMPLE_ROWS: ExportRow[] = [
  { fileName: "sample-01-warehouse-nights.mp3", title: "Warehouse Nights", keyName: "A minor", camelot: "8A", bpm: 126, confidence: 0.96, durationSeconds: 214 },
  { fileName: "sample-02-sunday-market.mp3", title: "Sunday Market", keyName: "C major", camelot: "8B", bpm: 104, confidence: 0.93, durationSeconds: 187 },
  { fileName: "sample-03-blue-hour.mp3", title: "Blue Hour", keyName: "F major", camelot: "7B", bpm: 118, confidence: 0.89, durationSeconds: 245 },
  { fileName: "sample-04-low-tide.mp3", title: "Low Tide", keyName: "G minor", camelot: "6A", bpm: 92, confidence: 0.91, durationSeconds: 262 },
];

function confidenceLabel(confidence: number | null): string {
  return confidence === null ? "—" : `${Math.round(confidence * 100)}%`;
}

function timecode(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

export function SampleExport({
  downloadLabel,
  note,
  rows = SAMPLE_ROWS,
}: {
  downloadLabel: string;
  note?: string;
  rows?: ExportRow[];
}) {
  return (
    <figure className="kb-table">
      <div className="ss-scroll">
        <table>
          <caption>Sample batch — the same columns a Pro export carries</caption>
          <thead>
            <tr>
              {SAMPLE_COLUMNS.map((column) => (
                <th key={column} scope="col">{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.fileName}>
                <th scope="row">{row.fileName}</th>
                <td>{row.title}</td>
                <td>{row.keyName}</td>
                <td>{row.camelot}</td>
                <td>{row.bpm === null ? "—" : Math.round(row.bpm)}</td>
                <td>{confidenceLabel(row.confidence)}</td>
                <td>{row.durationSeconds === null ? "—" : timecode(row.durationSeconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption className="kb-checkline">
        <span>{note}</span>
        <button
          type="button"
          className="ss-secondary"
          onClick={() => downloadBlob(toCsv(rows, SAMPLE_COLUMNS), "pro-export-sample.csv")}
        >
          {downloadLabel}
        </button>
      </figcaption>
    </figure>
  );
}
