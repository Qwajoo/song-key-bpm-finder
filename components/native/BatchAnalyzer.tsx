"use client";

// The Pro batch analyzer: many audio files or a whole folder in, one key/BPM
// read per file, a results table out. Every file is decoded and read on the
// visitor's device — nothing is uploaded. Free sessions read one file per
// session (the same single-file read as the home tool); Pro reads up to 50,
// can order the table by the Camelot wheel with next-track suggestions, and
// export CSV / Rekordbox XML / Serato CSV or write the key and BPM into an
// MP3 copy's ID3 tags. Entitlements come from the site's own /api/pay/plan.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Dropzone, PrimaryAction, ToolFrame } from "@/components/Layout";
import { runAnalysis, type Stage } from "@/lib/audio/analyzer";
import { addToLibrary, entryId, type LibraryEntry } from "@/lib/library";
import { camelotCompare, nextTracks } from "@/lib/camelot";
import {
  downloadBlob,
  toCsv,
  toRekordboxXml,
  toSeratoCsv,
  withId3Tags,
  type ExportRow,
} from "@/lib/dj-export";
import { isPro, usePlan } from "@/lib/plan";
import type { UiStrings } from "@/lib/ui-strings";

const PRO_MAX_FILES = 50;
const AUDIO_RE = /\.(mp3|wav|m4a|flac|ogg)$/i;

type RowStatus = "queued" | "working" | "done" | "error" | "silent";

type Row = {
  file: File;
  name: string;
  status: RowStatus;
  fraction: number;
  stage: Stage;
  sample?: boolean;
  result?: Awaited<ReturnType<typeof runAnalysis>>;
};

function timecode(seconds: number): string {
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function rowToEntry(row: Row): LibraryEntry {
  return {
    id: entryId(row.name, row.result?.tempo?.bpm ?? 0),
    name: row.name,
    addedAt: Date.now(),
    keyName: row.result?.key?.name ?? "",
    camelot: row.result?.key?.camelot ?? "",
    bpm: row.result?.tempo?.bpm ?? 0,
    confidence: row.result?.key?.confidence ?? row.result?.tempo?.confidence ?? 0,
    durationSeconds: row.result?.seconds ?? 0,
  };
}

const EXPORT_COLUMNS = ["File", "Title", "Key", "Camelot", "BPM", "Confidence", "Length"];

export default function BatchAnalyzer({ ui }: { ui: UiStrings }) {
  const plan = usePlan();
  const pro = isPro(plan);
  const canDj = pro && plan.limits.dj_exports;
  const maxFiles = pro && plan.limits.batch ? PRO_MAX_FILES : 1;

  const [rows, setRows] = useState<Row[]>([]);
  const [over, setOver] = useState(false);
  const [running, setRunning] = useState(false);
  const [proNote, setProNote] = useState(false);
  const [sorted, setSorted] = useState(false);
  const [autoRun, setAutoRun] = useState(false);
  const [id3Note, setId3Note] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const patch = useCallback((name: string, next: Partial<Row>) => {
    setRows((current) => current.map((row) => (row.name === name ? { ...row, ...next } : row)));
  }, []);

  const pick = useCallback(
    (incoming: File[], isSample = false) => {
      const audio = incoming.filter((file) => AUDIO_RE.test(file.name));
      if (audio.length === 0) return;
      // A sample row is a preview only: the visitor's own files replace it so
      // the sample never takes the free session's single slot.
      const kept = isSample ? rows : rows.filter((row) => !row.sample);
      const room = maxFiles - kept.length;
      if (room <= 0) {
        setProNote(true);
        return;
      }
      const accepted = audio.slice(0, room);
      if (audio.length > room) setProNote(true);
      setRows([
        ...kept,
        ...accepted.map((file) => ({
          file,
          name: file.name,
          status: "queued" as RowStatus,
          fraction: 0,
          stage: "decode" as Stage,
          sample: isSample,
        })),
      ]);
    },
    [maxFiles, rows],
  );

  const [exampleState, setExampleState] = useState<"idle" | "loading" | "failed">("idle");
  const loadExample = useCallback(async () => {
    setExampleState("loading");
    try {
      const { exampleFile } = await import("@/lib/example");
      pick([await exampleFile("/sample/key-bpm-demo.wav", "night-loop-120bpm.wav")], true);
      setExampleState("idle");
      setAutoRun(true);
    } catch {
      setExampleState("failed");
    }
  }, [pick]);

  // Show the sample's own result on load, so the tool answers before the
  // visitor touches anything.
  useEffect(() => {
    void loadExample();
  }, []);

  const run = useCallback(async () => {
    setRunning(true);
    setProNote(false);
    const queue = rows.filter((row) => row.status === "queued");
    for (const row of queue) {
      patch(row.name, { status: "working", fraction: 0 });
      try {
        const result = await runAnalysis(row.file, (fraction, stage) =>
          patch(row.name, { fraction, stage }),
        );
        if (result.silent) {
          patch(row.name, { status: "silent", result, fraction: 1 });
          continue;
        }
        patch(row.name, { status: "done", result, fraction: 1 });
        addToLibrary([rowToEntry({ ...row, result })]);
      } catch {
        patch(row.name, { status: "error" });
      }
    }
    setRunning(false);
  }, [patch, rows]);

  // The sample control loads the demo file and immediately runs the batch,
  // so the rows a visitor is asked to verify are visible beside the button.
  useEffect(() => {
    if (autoRun && rows.some((row) => row.status === "queued")) {
      setAutoRun(false);
      void run();
    }
  }, [autoRun, rows, run]);

  const readRows = useMemo(() => rows.filter((row) => row.status === "done" && row.result), [rows]);

  const visible = useMemo(() => {
    if (!sorted) return readRows;
    return [...readRows].sort((a, b) =>
      camelotCompare(a.result?.key?.camelot ?? "", b.result?.key?.camelot ?? ""),
    );
  }, [readRows, sorted]);

  const suggestions = useMemo(() => {
    const entries = visible.map(rowToEntry);
    const map = new Map<string, string>();
    for (const entry of entries) {
      map.set(entry.id, nextTracks(entry, entries)[0]?.name ?? "");
    }
    return map;
  }, [visible]);

  const exportRows = useCallback(
    (): ExportRow[] =>
      readRows.map((row) => ({
        fileName: row.name,
        title: row.name.replace(/\.[^.]+$/, ""),
        keyName: row.result?.key?.name ?? "",
        camelot: row.result?.key?.camelot ?? "",
        bpm: row.result?.tempo?.bpm ?? null,
        confidence: row.result?.key?.confidence ?? null,
        durationSeconds: row.result?.seconds ?? null,
      })),
    [readRows],
  );

  const writeId3 = useCallback(async () => {
    const mp3s = readRows.filter((row) => /\.mp3$/i.test(row.name));
    if (mp3s.length === 0) {
      setId3Note(ui.batch.id3None);
      return;
    }
    setId3Note(null);
    for (const row of mp3s) {
      const blob = await withId3Tags(row.file, {
        title: row.name.replace(/\.[^.]+$/, ""),
        key: row.result?.key?.name ?? "",
        bpm: row.result?.tempo?.bpm ?? null,
      });
      downloadBlob(blob, `${row.name.replace(/\.mp3$/i, "")} (key+bpm tagged).mp3`);
    }
  }, [readRows, ui.batch.id3None]);

  const finished = rows.filter((row) => row.status !== "queued" && row.status !== "working").length;
  const percent = rows.length ? Math.round((finished / rows.length) * 100) : 0;
  const state = running ? "working" : rows.some((row) => row.status === "error") ? "error" : rows.length ? "result" : "idle";

  const limitNote = ui.batch.freeNote;

  const input = (
    <div
      className="kb-input"
      style={{ cursor: "pointer" }}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest("label, button, input, a")) return;
        fileRef.current?.click();
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        pick(Array.from(e.dataTransfer.files));
      }}
    >
      <p className="muted">{ui.batch.statusNote}</p>
      <Dropzone
        className="kb-drop"
        over={over}
        choose={ui.batch.files}
        file={
          <>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg"
              onChange={(e) => {
                pick(Array.from(e.target.files ?? []));
                e.target.value = "";
              }}
              data-tool-input="files"
            />
            <button
              type="button"
              className="kb-quiet"
              onClick={() => {
                // The folder picker is created on click so the page keeps one
                // native file input for the tool contract.
                const inp = document.createElement("input");
                inp.type = "file";
                inp.multiple = true;
                inp.setAttribute("webkitdirectory", "");
                inp.setAttribute("directory", "");
                inp.onchange = () => pick(Array.from(inp.files ?? []));
                inp.click();
              }}
            >
              {ui.batch.folder ?? "Choose a folder"}
            </button>
          </>
        }
      >
        <strong className="kb-drop-title">{rows.length ? `${rows.length} ${ui.batch.files}` : ui.batch.drop}</strong>
        <span className="kb-hint">
          {ui.batch.formats} · {limitNote}
        </span>
      </Dropzone>

      <div className="kb-fields">
        <button
          type="button"
          className="ss-secondary"
          data-shipsite-example
          aria-busy={exampleState === "loading" || undefined}
          onClick={() => void loadExample()}
        >
          {exampleState === "loading" ? ui.batch.exampleLoading : ui.batch.example}
        </button>
        {rows.length ? (
          <button
            type="button"
            className="ss-secondary"
            onClick={() => {
              setRows([]);
              setSorted(false);
              setId3Note(null);
            }}
          >
            {ui.batch.clear}
          </button>
        ) : null}
      </div>

      <PrimaryAction
        onClick={() => {
          if (!rows.some((row) => row.status === "queued")) {
            fileRef.current?.focus();
            return;
          }
          void run();
        }}
        aria-disabled={rows.some((row) => row.status === "queued") ? undefined : true}
        aria-busy={running || undefined}
        hint={ui.batch.freeNote}
      >
        {running ? ui.batch.running : ui.finder.run}
      </PrimaryAction>

      {running || finished > 0 ? (
        <div
          className="kb-progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label={ui.batch.running}
        >
          <div className="kb-progress-fill" style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      {running || finished > 0 ? (
        <p className="kb-stage">{ui.batch.progress.replace("{done}", String(finished)).replace("{total}", String(rows.length))}</p>
      ) : null}

      {proNote ? (
        <p className="kb-note" data-error="limit">
          {ui.batch.freeNote}
        </p>
      ) : null}
    </div>
  );

  const table = rows.length ? (
    <div className="ss-scroll kb-table" data-tool-output>
      <table>
        <thead>
          <tr>
            <th scope="col">{ui.batch.tableHead.file}</th>
            <th scope="col">{ui.batch.tableHead.key}</th>
            <th scope="col">{ui.batch.tableHead.camelot}</th>
            <th scope="col">{ui.batch.tableHead.bpm}</th>
            <th scope="col">{ui.batch.tableHead.length}</th>
            <th scope="col">{ui.batch.tableHead.confidence}</th>
            {canDj ? <th scope="col">{ui.batch.nextTrack}</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} data-status={row.status}>
              <th scope="row">{row.name}</th>
              {row.status === "done" && row.result ? (
                <>
                  <td>{row.result.key?.name ?? ui.batch.none}</td>
                  <td>{row.result.key?.camelot ?? ui.batch.none}</td>
                  <td>{row.result.tempo ? Math.round(row.result.tempo.bpm) : ui.batch.none}</td>
                  <td>{timecode(row.result.seconds)}</td>
                  <td>{ui.finder[row.result.key?.band ?? "low"]}</td>
                  {canDj ? (
                    <td>{suggestions.get(entryId(row.name, row.result.tempo?.bpm ?? 0)) || ui.batch.none}</td>
                  ) : null}
                </>
              ) : row.status === "working" ? (
                <>
                  <td colSpan={canDj ? 6 : 5}>{ui.finder.stages[row.stage]}…</td>
                </>
              ) : row.status === "queued" ? (
                <td colSpan={canDj ? 6 : 5}>{ui.batch.queued.replace("{count}", "1")}</td>
              ) : row.status === "silent" ? (
                <td colSpan={canDj ? 6 : 5}>
                  {ui.batch.silentFile}
                </td>
              ) : (
                <td colSpan={canDj ? 6 : 5}>{`${row.name} ${ui.batch.errFile}`}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : undefined;

  const proTools = rows.length ? (
    canDj ? (
      <div className="kb-fields">
        <button type="button" className="ss-secondary" onClick={() => setSorted((s) => !s)}>
          {ui.batch.sortTitle}
        </button>
        <button type="button" className="ss-secondary" onClick={() => downloadBlob(toCsv(exportRows(), EXPORT_COLUMNS), "song-key-bpm.csv")}>
          {ui.batch.exportCsv}
        </button>
        <button type="button" className="ss-secondary" onClick={() => downloadBlob(toRekordboxXml(exportRows(), "Song Key & BPM Finder"), "rekordbox.xml")}>
          {ui.batch.exportRekordbox}
        </button>
        <button type="button" className="ss-secondary" onClick={() => downloadBlob(toSeratoCsv(exportRows(), EXPORT_COLUMNS), "serato.csv")}>
          {ui.batch.exportSerato}
        </button>
        <button type="button" className="ss-secondary" onClick={() => void writeId3()}>
          {ui.batch.writeId3}
        </button>
        <span className="kb-hint">{id3Note ?? ui.batch.id3Note}</span>
        {sorted ? <span className="kb-hint">{ui.batch.sortHint}</span> : null}
      </div>
    ) : null
  ) : null;

  const resultBlock = rows.length ? (
    <div className="kb-result">
      {table}
      {proTools}
      <p className="kb-hint">{ui.batch.saved}</p>
    </div>
  ) : undefined;

  return (
    <div
      data-capability="batch-analyze"
      data-operation="batch-analysis"
      data-state={state}
    >
      <ToolFrame id="batch-analyzer" label={ui.batch.title} input={input} result={resultBlock} state={state} />
    </div>
  );
}
