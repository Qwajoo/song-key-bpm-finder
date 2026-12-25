"use client";

// The pitch and BPM changer: the file decodes on the device, resampling applies
// the semitone shift, a WSOLA stretch applies the tempo, and the result lands as
// an A/B pair of players with the exports the visitor's plan allows (MP3 free up
// to 10 minutes, lossless WAV on Pro). Everything runs locally; nothing uploads.
import { useCallback, useEffect, useRef, useState } from "react";
import { decodeFile, DecodeError, runAnalysis, type AnalysisResult } from "@/lib/audio/analyzer";
import { encodeWav, toTransformBuffer, transformBuffer, type TransformBuffer } from "@/lib/audio/transform";
import { keyShifted } from "@/lib/audio/keys";
import { ToolFrame, Dropzone, PrimaryAction } from "@/components/Layout";
import { WaitOffer } from "@/components/site/WaitOffer";
import type { UiStrings } from "@/lib/ui-strings";
import { isPro, usePlan } from "@/lib/plan";
import { track } from "@/lib/shipsite-events";

/** The free MP3 ceiling is read at runtime from /api/pay/plan
 *  (mp3_cap_minutes: 10 on free, 0 = no cap on Pro). */

type LameEncoder = {
  encodeBuffer(left: Int16Array, right?: Int16Array): Int8Array;
  flush(): Int8Array;
};

type RunResult = {
  seconds: number;
  mp3Url: string;
  wavUrl: string;
  mp3Bytes: number;
  wavBytes: number;
};

type Readout = {
  loading: boolean;
  silent: boolean;
  failed: boolean;
  keyName: string | null;
  camelot: string | null;
  bpm: number | null;
  seconds: number;
};

function clampPitch(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(12, Math.max(-12, Math.round(value)));
}

function clampTempo(value: number): number {
  if (!Number.isFinite(value)) return 100;
  return Math.min(150, Math.max(50, Math.round(value)));
}

function timecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function toInt16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/** 192 kbps stereo MP3, chunked so the page stays responsive while encoding. */
async function encodeMp3(buffer: TransformBuffer, onProgress: (fraction: number) => void): Promise<Blob> {
  const mod = (await import("@breezystack/lamejs")) as unknown as {
    Mp3Encoder: new (channels: number, sampleRate: number, kbps: number) => LameEncoder;
    default?: { Mp3Encoder: new (channels: number, sampleRate: number, kbps: number) => LameEncoder };
  };
  const lame = mod.default ?? mod;
  const stereo = buffer.channels.length >= 2;
  const encoder = new lame.Mp3Encoder(stereo ? 2 : 1, buffer.sampleRate, 192);
  const left = toInt16(buffer.channels[0] ?? new Float32Array(1));
  const right = stereo ? toInt16(buffer.channels[1]) : null;
  const parts: BlobPart[] = [];
  const pushBytes = (out: Int8Array) => {
    if (out.length <= 0) return;
    const bytes = new Uint8Array(out.length);
    bytes.set(out);
    parts.push(bytes);
  };
  const chunk = 1152;
  for (let i = 0; i < left.length; i += chunk) {
    const l = left.subarray(i, Math.min(i + chunk, left.length));
    const r = right ? right.subarray(i, Math.min(i + chunk, right.length)) : undefined;
    pushBytes(r ? encoder.encodeBuffer(l, r) : encoder.encodeBuffer(l));
    onProgress(Math.min(1, (i + chunk) / Math.max(1, left.length)));
    if ((i / chunk) % 128 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  pushBytes(encoder.flush());
  return new Blob(parts, { type: "audio/mpeg" });
}

function Player({ name, label, src, solo, onActivate, ui }: {
  name: string;
  label: string;
  src: string;
  solo: boolean;
  onActivate: (name: string) => void;
  ui: UiStrings;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);

  useEffect(() => {
    setTime(0);
    setPlaying(false);
    setDuration(0);
  }, [src]);

  useEffect(() => {
    const a = audioRef.current;
    if (a && !solo && !a.paused) a.pause();
  }, [solo]);

  return (
    <div className="kb-player" data-player={name}>
      <p className="kb-player-label">{label}</p>
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => { setPlaying(true); onActivate(name); }}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
      />
      <div className="kb-player-row">
        <button
          type="button"
          className={playing ? "kb-play kb-play-on" : "kb-play"}
          aria-label={playing ? ui.pitch.pause : ui.pitch.play}
          aria-pressed={playing}
          onClick={() => {
            const a = audioRef.current;
            if (!a) return;
            if (a.paused) void a.play().catch(() => {});
            else a.pause();
          }}
        >
          {playing ? (
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
              <rect x="3" y="2" width="3.6" height="12" />
              <rect x="9.4" y="2" width="3.6" height="12" />
            </svg>
          ) : (
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
              <path d="M4 2l9 6-9 6z" />
            </svg>
          )}
        </button>
        <input
          type="range"
          className="kb-seek"
          min={0}
          max={duration > 0 ? duration : 1}
          step={0.01}
          value={Math.min(time, duration > 0 ? duration : 1)}
          aria-label={`${label} — ${ui.finder.duration}`}
          onChange={(e) => {
            const a = audioRef.current;
            const v = Number(e.target.value);
            if (a) {
              a.currentTime = v;
              setTime(v);
            }
          }}
        />
        <span className="kb-time">{timecode(time)} / {timecode(duration)}</span>
      </div>
    </div>
  );
}

export default function PitchChanger({ ui }: { ui: UiStrings }) {
  const [file, setFile] = useState<File | null>(null);
  const [autoRun, setAutoRun] = useState(false);
  const [pitchVal, setPitchVal] = useState(0);
  const [tempoVal, setTempoVal] = useState(100);
  const [over, setOver] = useState(false);
  const [phase, setPhase] = useState<"input" | "working" | "done" | "error">("input");
  const [progress, setProgress] = useState(0);
  const [stageKey, setStageKey] = useState<"decode" | "render" | "encode" | "done">("decode");
  const [errorKind, setErrorKind] = useState<null | "decode" | "generic">(null);
  const [readout, setReadout] = useState<Readout | null>(null);
  const [result, setResult] = useState<RunResult | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [active, setActive] = useState<string | null>(null);
  const [origUrl, setOrigUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const runUrlsRef = useRef<string[]>([]);

  const pick = useCallback((files: File[]) => {
    const next = files[0];
    if (!next) return;
    setFile(next);
    setResult(null);
    setErrorKind(null);
    setPhase("input");
    setActive(null);
  }, []);

  const [exampleState, setExampleState] = useState<"idle" | "loading" | "failed">("idle");
  const loadExample = async () => {
    setExampleState("loading");
    try {
      const { exampleFile } = await import("@/lib/example");
      pick([await exampleFile("/sample/key-bpm-demo.wav", "night-loop-120bpm.wav")]);
      setExampleState("idle");
      setAutoRun(true);
    } catch {
      setExampleState("failed");
    }
  };

  // Show the sample's own result on load, so the tool answers before the
  // visitor touches anything.
  useEffect(() => {
    void loadExample();
  }, []);

  useEffect(() => {
    if (!file) {
      setOrigUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setOrigUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    return () => {
      for (const u of runUrlsRef.current) URL.revokeObjectURL(u);
    };
  }, []);

  // The plan's promise: the tool reads the file's own key and BPM first. The
  // analysis runs beside the render, never gating it.
  useEffect(() => {
    if (!file) {
      setReadout(null);
      return;
    }
    let dead = false;
    setReadout({ loading: true, silent: false, failed: false, keyName: null, camelot: null, bpm: null, seconds: 0 });
    runAnalysis(file, () => {})
      .then((r: AnalysisResult) => {
        if (dead) return;
        setReadout({
          loading: false,
          silent: r.silent,
          failed: false,
          keyName: r.silent ? null : r.key?.name ?? null,
          camelot: r.silent ? null : r.key?.camelot ?? null,
          bpm: r.silent ? null : r.tempo?.bpm ?? null,
          seconds: r.seconds,
        });
      })
      .catch(() => {
        if (!dead) setReadout((prev) => (prev ? { ...prev, loading: false, failed: true } : prev));
      });
    return () => {
      dead = true;
    };
  }, [file]);

  const run = useCallback(async () => {
    if (!file || phase === "working") return;
    if (!fileInputRef.current && !file) return;
    setPhase("working");
    setErrorKind(null);
    setActive(null);
    setAttempt((a) => a + 1);
    setProgress(3);
    setStageKey("decode");
    try {
      const buf = await decodeFile(file);
      const st = clampPitch(pitchVal);
      const tp = clampTempo(tempoVal);
      const src = toTransformBuffer(buf);
      setStageKey("render");
      const changed = await transformBuffer(src, {
        semitones: st,
        tempoPercent: tp,
        onProgress: (fraction, stage) => {
          setProgress(stage === "resample" ? 8 + fraction * 22 : 30 + fraction * 45);
        },
      });
      setStageKey("encode");
      setProgress(78);
      const wav = encodeWav(changed);
      const mp3 = await encodeMp3(changed, (f) => setProgress(80 + f * 18));
      setStageKey("done");
      setProgress(100);
      for (const u of runUrlsRef.current) URL.revokeObjectURL(u);
      const wavUrl = URL.createObjectURL(wav);
      const mp3Url = URL.createObjectURL(mp3);
      runUrlsRef.current = [wavUrl, mp3Url];
      setResult({
        seconds: buf.duration > 0 ? buf.duration : src.length / src.sampleRate,
        mp3Url,
        wavUrl,
        mp3Bytes: mp3.size,
        wavBytes: wav.size,
      });
      setPhase("done");
    } catch (e) {
      setErrorKind(e instanceof DecodeError ? "decode" : "generic");
      setPhase("error");
    }
  }, [file, phase, pitchVal, tempoVal]);

  // The sample control loads the demo file and immediately runs the analysis,
  // so the result a visitor is asked to verify is visible beside the button.
  useEffect(() => {
    if (autoRun && file) {
      setAutoRun(false);
      void run();
    }
  }, [autoRun, file, run]);

  const st = clampPitch(pitchVal);
  const tp = clampTempo(tempoVal);
  const t = tp / 100;
  const seconds = result?.seconds ?? 0;
  const silentRead = readout?.silent ?? false;
  const changedKey = readout && !readout.silent && readout.keyName ? keyShifted(readout.keyName, st) : null;
  const changedBpm = readout && !readout.silent && readout.bpm ? Math.round(readout.bpm * t * 10) / 10 : null;
  const plan = usePlan();
  const pro = isPro(plan);
  const capSeconds =
    plan.limits.mp3_cap_minutes > 0 ? plan.limits.mp3_cap_minutes * 60 : Infinity;
  const lengthBlocked = seconds > capSeconds;

  const downloadName = useCallback((kind: "mp3" | "wav"): string => {
    const base = (file?.name ?? "track").replace(/\.[^.]+$/, "").replace(/[^\w- ]+/g, "").trim() || "track";
    return `${base} (${st >= 0 ? "+" : ""}${st} st, ${tp}%).${kind}`;
  }, [file, st, tp]);

  const readoutNote =
    readout && !readout.loading && !readout.failed && !readout.silent && readout.keyName && readout.bpm ? (
      <p className="kb-readoutline">
        {ui.finder.key} <strong>{readout.keyName}</strong> ({readout.camelot}) · {ui.finder.bpm}{" "}
        <strong>{Math.round(readout.bpm)}</strong>
      </p>
    ) : null;

  const input = (
    <div
      className="kb-input"
      style={{ cursor: "pointer" }}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest("label, button, input, a")) return;
        fileInputRef.current?.click();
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
      <Dropzone
        className="kb-drop"
        over={over}
        choose={ui.pitch.choose}
        file={
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg"
            onChange={(e) => pick(Array.from(e.target.files ?? []))}
            data-tool-input="file"
          />
        }
      >
        <strong className="kb-drop-title">{file ? file.name : ui.pitch.drop}</strong>
        <span className="kb-hint">{file ? formatBytes(file.size) : ui.pitch.formats}</span>
      </Dropzone>

      <div className="kb-example">
        <button
          type="button"
          className="ss-secondary"
          data-shipsite-example
          aria-busy={exampleState === "loading" || undefined}
          onClick={() => void loadExample()}
        >
          {exampleState === "loading" ? ui.pitch.exampleLoading : ui.pitch.example}
        </button>
        <span className="kb-example-credit" data-shipsite-example-credit>{ui.pitch.exampleCredit}</span>
        {exampleState === "failed" ? <p className="kb-note" role="alert">{ui.pitch.exampleFailed}</p> : null}
      </div>

      {readoutNote}

      <div className="kb-fields">
        <label className="kb-field">
          <span className="kb-field-label">
            {ui.pitch.pitch} <em>{ui.pitch.pitchUnit}</em>
          </span>
          <input
            type="number"
            min={-12}
            max={12}
            step={1}
            value={pitchVal}
            onChange={(e) => setPitchVal(Number(e.target.value))}
            aria-label={`${ui.pitch.pitch} (${ui.pitch.pitchUnit})`}
            data-tool-input="key-shift"
          />
        </label>
        <label className="kb-field">
          <span className="kb-field-label">
            {ui.pitch.tempo} <em>{ui.pitch.tempoUnit}</em>
          </span>
          <input
            type="number"
            min={50}
            max={150}
            step={1}
            value={tempoVal}
            onChange={(e) => setTempoVal(Number(e.target.value))}
            aria-label={`${ui.pitch.tempo} (${ui.pitch.tempoUnit})`}
            data-tool-input="tempo-change"
          />
        </label>
      </div>

      <PrimaryAction
        data-jtbd-action="run-pitch-shift"
        onClick={() => {
          if (!file) {
            fileInputRef.current?.focus();
            return;
          }
          void run();
        }}
        aria-disabled={file ? undefined : true}
        aria-busy={phase === "working" || undefined}
        hint={ui.pitch.notReady}
      >
        {phase === "working" ? ui.pitch.running : ui.pitch.run}
      </PrimaryAction>

      {phase === "working" ? (
        <>
          <div
            className="kb-progress"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
            aria-label={ui.pitch.stages[stageKey]}
          >
            <div className="kb-progress-fill" style={{ width: `${Math.round(progress)}%` }} />
          </div>
          <p className="kb-stage">{ui.pitch.stages[stageKey]}…</p>
          <WaitOffer
            running={phase === "working"}
            attempt={attempt}
            title={ui.paywall.waitPitchTitle}
            facts={ui.paywall.waitPitchFacts}
            note={ui.paywall.waitNote}
            dismiss={ui.paywall.dismiss}
            link={ui.paywall.link}
          />
        </>
      ) : null}

      {errorKind ? (
        <div className="kb-errorbox">
          <p className="kb-error" role="alert" data-error={errorKind}>
            {errorKind === "decode" ? ui.pitch.errDecode : ui.pitch.errGeneric}
          </p>
          <button type="button" className="ss-secondary" onClick={() => void run()}>
            {ui.pitch.retry}
          </button>
        </div>
      ) : null}
    </div>
  );

  const resultBlock: React.ReactNode =
    result === null ? undefined : (
      <div className="kb-result" data-tool-output>
        {silentRead ? <p className="kb-note" data-error="silent">{ui.pitch.silentNote}</p> : null}

        <dl className="kb-readout">
          <div className="kb-read-grid kb-abgrid">
            <div>
              <dt>{ui.pitch.original}</dt>
              <dd>
                <span className="kb-line">
                  {ui.finder.key}:{" "}
                  {readout && !readout.silent && readout.keyName ? `${readout.keyName} (${readout.camelot})` : "—"}
                </span>
                <span className="kb-line">
                  {ui.finder.bpm}: {readout && !readout.silent && readout.bpm ? Math.round(readout.bpm) : "—"}
                </span>
                <span className="kb-line">{ui.finder.duration}: {timecode(seconds)}</span>
              </dd>
            </div>
            <div>
              <dt>{ui.pitch.changed}</dt>
              <dd>
                <span className="kb-line">
                  {ui.finder.key}: {changedKey ? `${changedKey.name} (${changedKey.camelot})` : "—"}
                </span>
                <span className="kb-line">{ui.finder.bpm}: {changedBpm ?? "—"}</span>
                <span className="kb-line">{ui.finder.duration}: {timecode(seconds / t)}</span>
              </dd>
            </div>
          </div>
        </dl>

        <div className="kb-players">
          {origUrl ? (
            <Player name="original" label={ui.pitch.original} src={origUrl} solo={active === "original"} onActivate={setActive} ui={ui} />
          ) : null}
          <Player name="changed" label={ui.pitch.changed} src={result.wavUrl} solo={active === "changed"} onActivate={setActive} ui={ui} />
        </div>

        <div className="kb-exports">
          <div className="kb-export">
            {lengthBlocked ? (
              <p className="kb-note" data-error="length">
                {ui.pitch.capNote.replace("{minutes}", String(Math.ceil(seconds / 60)))}
              </p>
            ) : (
              <a className="ss-secondary" href={result.mp3Url} download={downloadName("mp3")} data-shipsite-export="mp3" onClick={() => track("export", { format: "mp3" })}>
                {ui.pitch.exportMp3}
              </a>
            )}
            {!lengthBlocked ? <span className="kb-hint">{ui.pitch.mp3Note}</span> : null}
          </div>
          <div className="kb-export">
            {pro && plan.limits.wav_export ? (
              <a className="ss-secondary" href={result.wavUrl} download={downloadName("wav")} data-shipsite-export="wav" onClick={() => track("export", { format: "wav" })}>
                {ui.pitch.exportWav}
              </a>
            ) : null}
            <span className="kb-hint">
              {pro && plan.limits.wav_export ? ui.pitch.wavProNote : ui.pitch.wavNote}
            </span>
          </div>
        </div>
      </div>
    );

  const state = phase === "working" ? "working" : phase === "error" ? "error" : result ? "result" : "idle";

  return (
    <div
      data-capability="pitch-bpm-changer"
      data-operation="pitch-shift"
      data-state={state}
      data-error={state === "error" ? errorKind ?? undefined : undefined}
    >
    <ToolFrame
      id="pitch-bpm-changer"
      label={ui.pitch.label}
      input={input}
      result={resultBlock}
      state={state}
      error={errorKind ?? undefined}
    />
    </div>
  );
}
