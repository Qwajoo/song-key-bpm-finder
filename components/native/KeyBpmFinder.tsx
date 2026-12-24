"use client";

// The home tool: one audio file in, its key (Camelot code, relative key,
// neighbours), BPM and a confidence band out — decoded and read entirely in the
// visitor's browser. No sample ever leaves the page.

import { useCallback, useRef, useState } from "react";
import { ToolFrame, Dropzone, PrimaryAction } from "@/components/Layout";
import { WaitOffer } from "@/components/site/WaitOffer";
import { runAnalysis, DecodeError } from "@/lib/audio/analyzer";
import type { AnalysisResult, Stage } from "@/lib/audio/analyzer";
import type { UiStrings } from "@/lib/ui-strings";

type RunState = "idle" | "working" | "success" | "error";

function timecode(seconds: number): string {
  const whole = Math.floor(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/* ---------------------------------------------------------------- Camelot ring */

function ringSeg(cx: number, cy: number, r1: number, r2: number, a0: number, a1: number): string {
  const p = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  return `M ${p(r2, a0)} A ${r2} ${r2} 0 0 1 ${p(r2, a1)} L ${p(r1, a1)} A ${r1} ${r1} 0 0 0 ${p(r1, a0)} Z`;
}

/** The visitor's key on the Camelot wheel, drawn from the analysis itself: the
 * detected wedge lit in the accent, its smooth-mix neighbours one tone softer. */
export function CamelotRing({ camelot, neighbours }: { camelot: string; neighbours: string }) {
  const nb = new Set(neighbours.split(/[,\s]+/).filter(Boolean));
  const step = (Math.PI * 2) / 12;
  const gap = 0.012;
  const wedges: React.ReactNode[] = [];
  const labels: React.ReactNode[] = [];
  for (let i = 1; i <= 12; i++) {
    const a0 = -Math.PI / 2 + (i - 1) * step + gap;
    const a1 = -Math.PI / 2 + i * step - gap;
    const mid = (a0 + a1) / 2;
    for (const band of ["A", "B"] as const) {
      const code = `${i}${band}`;
      const outer = band === "A";
      const cls = code === camelot ? "kb-ring-seg on" : nb.has(code) ? "kb-ring-seg nb" : "kb-ring-seg";
      wedges.push(<path key={code} d={ringSeg(100, 100, outer ? 62 : 38, outer ? 86 : 60, a0, a1)} className={cls} />);
      labels.push(
        <text
          key={code}
          x={100 + (outer ? 74 : 49) * Math.cos(mid)}
          y={100 + (outer ? 74 : 49) * Math.sin(mid) + 4.5}
          textAnchor="middle"
          className={code === camelot ? "kb-ring-key on" : nb.has(code) ? "kb-ring-key nb" : "kb-ring-key"}
        >
          {code}
        </text>
      );
    }
  }
  return (
    <svg className="kb-ring" viewBox="0 0 200 200" role="img" aria-label={`Camelot position ${camelot} on the Camelot wheel`}>
      <circle cx="100" cy="100" r="30" className="kb-ring-core" />
      <text x="100" y="108" textAnchor="middle" className="kb-ring-camelot">{camelot}</text>
      {wedges}
      {labels}
    </svg>
  );
}

/* ---------------------------------------------------------------- the tool */

// A small demo beat rendered in the page: 10 s, 120 BPM clicks over an A minor
// chord. The real engine analyses it like any visitor file; nothing is uploaded.
function makeSampleFile(): File {
  const rate = 22050;
  const seconds = 10;
  const n = rate * seconds;
  const pcm = new Int16Array(n);
  const chord = [220, 261.63, 329.63, 110]; // A3 C4 E4 A2
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    let v = 0;
    for (const f of chord) v += Math.sin(2 * Math.PI * f * t) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 2 * t));
    v *= 0.12;
    const beat = (t * 2) % 1; // 120 BPM
    if (beat < 0.004) v += 0.9 * (1 - beat / 0.004);
    else if (((t * 2 + 0.5) % 1) < 0.002) v += 0.4;
    const env = Math.min(1, t * 4, (seconds - t) * 2);
    pcm[i] = Math.round(Math.max(-1, Math.min(1, v * env)) * 32000);
  }
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + n * 2, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(n * 2, 40);
  return new File([header, pcm], "sample-120bpm-a-minor.wav", { type: "audio/wav" });
}

export function KeyBpmFinder({ ui }: { ui: UiStrings }) {
  const [file, setFile] = useState<File | null>(null);
  const [state, setState] = useState<RunState>("idle");
  const [progress, setProgress] = useState<{ fraction: number; stage: Stage }>({ fraction: 0, stage: "decode" });
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [copied, setCopied] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const lastFile = useRef<File | null>(null);

  const pick = (files: FileList | null) => {
    const next = files && files.length > 0 ? files[0] : null;
    lastFile.current = next;
    setFile(next);
    setResult(null);
    setErrorCode(null);
    setState("idle");
    setCopied(false);
  };

  const run = useCallback(async (override?: File) => {
    const target = override ?? lastFile.current;
    if (!target) {
      fileRef.current?.focus();
      return;
    }
    setState("working");
    setErrorCode(null);
    setResult(null);
    setCopied(false);
    setAttempt((a) => a + 1);
    try {
      const read = await runAnalysis(target, (fraction, stage) => setProgress({ fraction, stage }));
      setResult(read);
      setState("success");
    } catch (error) {
      setErrorCode(error instanceof DecodeError ? "unsupported_format" : "processing_failed");
      setState("error");
    }
  }, []);

  const copy = async () => {
    if (!result?.key || !result.tempo) return;
    const text = [
      `${result.fileName}`,
      `Key: ${result.key.name} (Camelot ${result.key.camelot})`,
      `${ui.finder.relative}: ${result.key.relative} (${result.key.relativeCamelot})`,
      `${ui.finder.mixes}: ${result.key.neighbours}`,
      `BPM: ${result.tempo.bpm.toFixed(1)}`,
      `${ui.finder.confidence}: ${result.key.band} (${result.key.confidence}/100)`,
      `${ui.finder.duration}: ${timecode(result.seconds)}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the clipboard may refuse; the readout above is the fallback */
    }
  };

  const pct = Math.round(progress.fraction * 100);
  const input = (
    <div className="kb-input">
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          pick(event.dataTransfer.files);
        }}
      >
        <Dropzone
          over={over}
          choose={ui.finder.choose}
          file={
            <input
              ref={fileRef}
              type="file"
              data-tool-input="file"
              accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg,.aac"
              className="ss-file-input"
              onChange={(event) => pick(event.target.files)}
            />
          }
        >
          <p className="kb-drop-line">{file ? file.name : ui.finder.drop}</p>
          <p className="kb-drop-formats">{ui.finder.formats}</p>
        </Dropzone>
      </div>
      <PrimaryAction
        data-jtbd-action="run-analysis"
        aria-disabled={!file || state === "working"}
        aria-busy={state === "working" ? true : undefined}
        onClick={() => {
          if (!file || state === "working") {
            if (!file) fileRef.current?.focus();
            return;
          }
          void run();
        }}
        hint={ui.finder.notReady}
      >
        {state === "working" ? ui.finder.running : ui.finder.run}
      </PrimaryAction>
      <button
        type="button"
        className="kb-quiet kb-sample"
        data-shipsite-example="run-sample"
        data-shipsite-example-credit="0"
        disabled={state === "working"}
        onClick={() => {
          const sample = makeSampleFile();
          lastFile.current = sample;
          setFile(sample);
          setErrorCode(null);
          void run(sample);
        }}
      >
        {ui.finder.sample}
      </button>
      <p className="ss-hint">{ui.finder.sampleNote}</p>
      {state === "working" ? (
        <>
          <div className="kb-progressline">
            <div
              className="kb-progress"
              role="progressbar"
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={ui.finder.running}
            >
              <div className="kb-progress-fill" style={{ width: `${pct}%` }} />
            </div>
            <p className="kb-stage">{ui.finder.stages[progress.stage]} · {pct}%</p>
          </div>
          <WaitOffer
            running={state === "working"}
            attempt={attempt}
            title={ui.paywall.waitFinderTitle}
            facts={ui.paywall.waitFinderFacts}
            note={ui.paywall.waitNote}
            dismiss={ui.paywall.dismiss}
          />
        </>
      ) : null}
      {state === "error" ? (
        <div className="kb-error" role="alert">
          <p>{errorCode === "unsupported_format" ? ui.finder.errDecode : ui.finder.errGeneric}</p>
          <button type="button" className="ss-secondary" onClick={() => void run()}>
            {ui.finder.retry}
          </button>
        </div>
      ) : null}
    </div>
  );

  const resultBlock: React.ReactNode =
    result === null
      ? undefined
      : (
        <div className="kb-result" data-tool-output>
          {result.silent ? (
            <>
              <p className="kb-note" data-error="silent">{ui.finder.silentNote}</p>
              <dl className="kb-readout kb-readout-muted">
                <div className="kb-read-item"><dt>{ui.finder.bpm}</dt><dd>—</dd></div>
                <div className="kb-read-item"><dt>{ui.finder.confidence}</dt><dd>—</dd></div>
                <div className="kb-read-item"><dt>{ui.finder.camelot}</dt><dd>—</dd></div>
              </dl>
            </>
          ) : result.key && result.tempo ? (
            <>
              <div className="kb-result-main">
                <figure className="kb-ringfig">
                  <CamelotRing camelot={result.key.camelot} neighbours={result.key.neighbours} />
                  <figcaption className="kb-ring-caption">{ui.finder.ringCaption}</figcaption>
                </figure>
                <dl className="kb-readout">
                  <div className="kb-read-main">
                    <dt>{ui.finder.key}</dt>
                    <dd className="kb-keyline">
                      <span className="kb-keyname">{result.key.name}</span>
                      <span className="kb-camelot">{result.key.camelot}</span>
                    </dd>
                  </div>
                  <div className="kb-read-main">
                    <dt>{ui.finder.bpm}</dt>
                    <dd className="kb-bpmline">
                      <span className="kb-big">{result.tempo.bpm.toFixed(1)}</span>
                      <span className="kb-unit">{ui.finder.bpm}</span>
                    </dd>
                  </div>
                  <div className="kb-read-grid">
                    <div>
                      <dt>{ui.finder.confidence}</dt>
                      <dd>
                        {result.key.band} · {result.key.confidence}/100
                      </dd>
                    </div>
                    <div>
                      <dt>{ui.finder.relative}</dt>
                      <dd>
                        {result.key.relative} ({result.key.relativeCamelot})
                      </dd>
                    </div>
                    <div>
                      <dt>{ui.finder.mixes}</dt>
                      <dd>{result.key.neighbours}</dd>
                    </div>
                    <div>
                      <dt>{ui.finder.duration}</dt>
                      <dd>{timecode(result.seconds)}</dd>
                    </div>
                  </div>
                  {result.key.candidates.length > 0 ? (
                    <div className="kb-read-alt">
                      <dt>{ui.finder.candidates}</dt>
                      <dd>{result.key.candidates.map((c) => `${c.name} (${c.camelot})`).join(", ")}</dd>
                    </div>
                  ) : null}
                  {result.key.band === "low" ? <p className="kb-note">{ui.finder.lowNote}</p> : null}
                </dl>
              </div>
              <div className="kb-result-actions">
                <button type="button" className="ss-secondary" onClick={() => void copy()}>
                  {copied ? ui.finder.copied : ui.finder.copy}
                </button>
              </div>
            </>
          ) : null}
        </div>
      );

  return (
    <div
      data-capability="analyzer-tool"
      data-operation="file-transform"
      data-state={state}
      data-error={state === "error" ? errorCode ?? undefined : undefined}
    >
      <ToolFrame
        id="tool"
        label={ui.finder.label}
        input={input}
        result={resultBlock}
        state={state}
        error={errorCode ?? undefined}
      />
    </div>
  );
}
