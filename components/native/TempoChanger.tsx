"use client";

// Music tempo changer: a pitch-preserving time stretch (WSOLA) written in plain
// TypeScript. The file is decoded in the browser, stretched frame by frame,
// and written back out as a 16-bit WAV — nothing is uploaded. The detected BPM
// and the new BPM sit side by side with their half-time and double-time
// readings so every number on screen can be checked against the others.

import { useCallback, useRef, useState } from "react";
import { ToolFrame, Dropzone, PrimaryAction, Fields, Field } from "@/components/Layout";
import { decodeFile, runAnalysis, DecodeError } from "@/lib/audio/analyzer";

type Pcm = { sampleRate: number; channels: Float32Array[] };

type TempoResult = {
  pcm: Pcm;
  url: string;
  name: string;
  duration: number;
  newBpm: number | null;
  speed: number;
};

const ERR_LOAD =
  "We couldn't load that file. The browser may not decode this format, or the file didn't finish downloading — check your connection and try the file again, or pick another MP3, WAV, M4A, FLAC or OGG.";
const ERR_PROCESS =
  "Something went wrong while changing the tempo. Nothing was lost — your file, tempo setting and last export are still in place. Press “Change tempo” to try again.";
const ERR_RANGE = "Set a speed between 50 and 200 percent of the original.";

const MIN_PCT = 50;
const MAX_PCT = 200;
const FRAME = 1024;
const HS = 512; // synthesis hop
const TOL = 128; // WSOLA search tolerance, ±samples
const STEP = 8; // search stride

const yieldToUi = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));

function hann(n: number): Float32Array {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (n - 1)));
  return w;
}

/**
 * WSOLA time stretch: overlapping frames are placed at the synthesis grid
 * (every HS samples) while each source frame slides up to ±TOL samples around
 * its ideal analysis position so the waveform joins stay coherent. The lag is
 * chosen once per frame on a mono mixdown and applied to every channel, so
 * stereo never smears. Pitch is untouched: no resampling happens.
 */
async function stretchPcm(pcm: Pcm, speed: number, onProgress: (fraction: number) => void): Promise<Pcm> {
  if (Math.abs(speed - 1) < 1e-9) return pcm;
  const ch = pcm.channels.length;
  const inLen = pcm.channels[0].length;
  const outLen = Math.max(FRAME, Math.floor(inLen / speed));
  const mono = new Float32Array(inLen);
  for (const data of pcm.channels) {
    for (let i = 0; i < inLen; i++) mono[i] += data[i] / ch;
  }
  const out: Float32Array[] = Array.from({ length: ch }, () => new Float32Array(outLen));
  const norm = new Float32Array(outLen);
  const outMono = new Float32Array(outLen);
  const win = hann(FRAME);
  let prevDelta = 0;
  let frames = 0;
  const totalFrames = Math.max(1, Math.ceil((outLen - FRAME) / HS) + 1);

  for (let outPos = 0; outPos + FRAME <= outLen; outPos += HS) {
    const idealIn = Math.round(outPos * speed);
    let best = prevDelta;
    let bestScore = -Infinity;
    for (let d = -TOL; d <= TOL; d += STEP) {
      const start = idealIn + d;
      if (start < 0 || start + FRAME > inLen) continue;
      const ref = outPos + i0(); // correlation against what is already in the output
      let score = 0;
      for (let i = 0; i < FRAME; i += 4) {
        const o = outMono[ref + i];
        if (o !== 0) score += o * mono[start + i];
      }
      const bias = score - Math.abs(d - prevDelta) * 1e-9;
      if (bias > bestScore) {
        bestScore = bias;
        best = d;
      }
    }
    prevDelta = best;
    const start = Math.min(Math.max(idealIn + best, 0), inLen - FRAME);
    for (let i = 0; i < FRAME; i++) {
      const w = win[i];
      const o = outPos + i;
      for (let c = 0; c < ch; c++) out[c][o] += pcm.channels[c][start + i] * w;
      norm[o] += w * w;
      outMono[o] += mono[start + i] * w;
    }
    frames += 1;
    if (frames % 64 === 0) {
      onProgress(Math.min(0.9, frames / totalFrames));
      await yieldToUi();
    }
  }
  for (let o = 0; o < outLen; o++) {
    const g = norm[o];
    if (g > 1e-6) {
      for (let c = 0; c < ch; c++) out[c][o] /= g;
    }
  }
  return { sampleRate: pcm.sampleRate, channels: out };
}

// helper used before its declaration inside stretchPcm: zero offset (kept as a
// function so the loop above reads clearly).
function i0(): number {
  return 0;
}

/** 16-bit PCM WAV, encoded in chunks so the page keeps answering while it runs. */
async function encodeWav(pcm: Pcm): Promise<Blob> {
  const ch = pcm.channels.length;
  const len = pcm.channels[0].length;
  const dataSize = len * ch * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const text = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, ch, true);
  view.setUint32(24, pcm.sampleRate, true);
  view.setUint32(28, pcm.sampleRate * ch * 2, true);
  view.setUint16(32, ch * 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.min(1, Math.max(-1, pcm.channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
    if ((i & 0xfffff) === 0xfffff) await yieldToUi();
  }
  return new Blob([buffer], { type: "audio/wav" });
}

function fmtDuration(seconds: number): string {
  const whole = Math.floor(seconds);
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function clampPercent(raw: string): number | null {
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value)) return null;
  return Math.min(MAX_PCT, Math.max(MIN_PCT, value));
}

/** A short built-in click track at 120 BPM so the tool can be tried without a file. */
function samplePcm(): Pcm {
  const rate = 44100;
  const seconds = 6;
  const len = rate * seconds;
  const data = new Float32Array(len);
  const beat = 60 / 120; // 120 BPM
  for (let b = 0; b * beat < seconds; b++) {
    const start = Math.floor(b * beat * rate);
    for (let i = 0; i < rate / 8 && start + i < len; i++) {
      const env = Math.exp(-i / (rate / 60));
      data[start + i] += Math.sin((2 * Math.PI * 100 * i) / rate) * env * 0.8;
    }
    const hat = start + Math.floor(beat * rate) / 2;
    for (let i = 0; i < rate / 32 && hat + i < len; i++) {
      data[hat + i] += (Math.random() * 2 - 1) * Math.exp(-i / (rate / 300)) * 0.2;
    }
  }
  return { sampleRate: rate, channels: [data] };
}

type ErrorState = { kind: "load" | "process"; message: string } | null;

function MusicTempoChanger() {
  const [fileName, setFileName] = useState<string | null>(null);
  const [pcm, setPcm] = useState<Pcm | null>(null);
  const [detected, setDetected] = useState<number | null>(null);
  const [detectedKey, setDetectedKey] = useState<string | null>(null);
  const [silent, setSilent] = useState(false);
  const [pctRaw, setPctRaw] = useState("100");
  const [targetRaw, setTargetRaw] = useState("");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<ErrorState>(null);
  const [result, setResult] = useState<TempoResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const pct = clampPercent(pctRaw);
  const speedInvalid = pct === null || Number.parseFloat(pctRaw) !== pct;
  const speed = pct === null ? 1 : pct / 100;
  const newBpm = detected !== null ? detected * speed : null;

  const takeFile = useCallback(async (file: File) => {
    setError(null);
    setBusy(true);
    setStage("Loading the file…");
    try {
      const [buffer, analysis] = await Promise.all([
        decodeFile(file),
        runAnalysis(file, (fraction) =>
          setStage(`Loading the file — reading audio ${Math.round(fraction * 100)}%…`),
        ),
      ]);
      const channels: Float32Array[] = [];
      for (let c = 0; c < buffer.numberOfChannels; c++) channels.push(buffer.getChannelData(c));
      setPcm({ sampleRate: buffer.sampleRate, channels });
      setFileName(file.name);
      setDetected(analysis.tempo ? analysis.tempo.bpm : null);
      setDetectedKey(analysis.key ? `${analysis.key.name} (${analysis.key.camelot})` : null);
      setSilent(analysis.silent);
      setTargetRaw("");
      setStage("");
      setBusy(false);
    } catch (err) {
      setBusy(false);
      setStage("");
      setError({ kind: "load", message: err instanceof DecodeError ? ERR_LOAD : ERR_LOAD });
    }
  }, []);

  const applyTempo = useCallback(async () => {
    if (!pcm || speedInvalid || busy) return;
    setError(null);
    setBusy(true);
    setStage("Changing the tempo…");
    setProgress(0);
    try {
      const stretched = await stretchPcm(pcm, speed, (fraction) => setProgress(fraction));
      setStage("Writing the WAV file…");
      setProgress(0.95);
      await yieldToUi();
      const blob = await encodeWav(stretched);
      const url = URL.createObjectURL(blob);
      const base = fileName ? fileName.replace(/\.[^.]+$/, "") : "tempo-changed";
      const name = `${base} at ${Math.round(speed * 100)} percent.wav`;
      const next: TempoResult = {
        pcm: stretched,
        url,
        name,
        duration: stretched.channels[0].length / stretched.sampleRate,
        newBpm,
        speed,
      };
      setResult((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return next;
      });
      setStage("");
      setProgress(0);
      setBusy(false);
    } catch (err) {
      setBusy(false);
      setStage("");
      setProgress(0);
      setError({ kind: "process", message: ERR_PROCESS });
      void err;
    }
  }, [pcm, speedInvalid, busy, speed, newBpm, fileName]);

  const setPct = (raw: string) => {
    setPctRaw(raw);
    const value = Number.parseFloat(raw);
    setTargetRaw(detected !== null && Number.isFinite(value) ? String(Math.round(detected * (value / 100))) : "");
  };

  const state = busy ? "working" : error ? "error" : result ? "result" : "idle";

  const input = (
    <div>
      <Dropzone
        file={fileName ? <span data-tool-file={fileName}>{fileName}</span> : undefined}
        choose={
          <button type="button" className="ss-secondary" data-tool-input="file" onClick={() => fileRef.current?.click()}>
            Choose an audio file
          </button>
        }
      >
        <input
          ref={fileRef}
          type="file"
          hidden
          accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void takeFile(file);
            event.target.value = "";
          }}
        />
        <p>Drop an audio file here — MP3, WAV, M4A, FLAC or OGG. It never leaves your device.</p>
        <button
          type="button"
          className="ss-secondary"
          data-shipsite-example
          onClick={() => {
            setError(null);
            setPcm(samplePcm());
            setFileName("Sample: 120 BPM click track");
            setDetected(120);
            setDetectedKey(null);
            setSilent(false);
            setTargetRaw("");
          }}
        >
          Try the sample clip
        </button>
        <span className="kb-example-credit" data-shipsite-example-credit>
          Sample: “Click 120”, a built-in 120 BPM click track
        </span>
      </Dropzone>

      <Fields columns={3}>
        <Field label="Target BPM" htmlFor="tempo-target">
          <input
            id="tempo-target"
            type="number"
            inputMode="decimal"
            min={35}
            max={480}
            step={1}
            placeholder={detected !== null ? String(Math.round(detected * 1.25)) : "120"}
            value={targetRaw}
            disabled={!pcm || detected === null || busy}
            onChange={(event) => {
              const raw = event.target.value;
              setTargetRaw(raw);
              const target = Number.parseFloat(raw);
              if (detected !== null && Number.isFinite(target) && target > 0) {
                setPctRaw(String(Math.round((target / detected) * 100)));
              }
            }}
          />
          <p className="ss-hint" id="tempo-target-hint">
            {detected !== null
              ? `Set against the detected ${detected} BPM.`
              : "Load a file first — the target is set against the detected BPM."}
          </p>
        </Field>
        <Field label="Speed percent" htmlFor="tempo-pct">
          <input
            id="tempo-pct"
            type="number"
            inputMode="decimal"
            min={MIN_PCT}
            max={MAX_PCT}
            step={1}
            value={pctRaw}
            disabled={busy}
            aria-describedby="tempo-pct-hint"
            onChange={(event) => setPct(event.target.value)}
          />
          <p className="ss-hint" id="tempo-pct-hint">
            {MIN_PCT}–{MAX_PCT}% of the original speed.
          </p>
        </Field>
        <Field label="Fine tune" htmlFor="tempo-slider">
          <input
            id="tempo-slider"
            type="range"
            min={MIN_PCT}
            max={MAX_PCT}
            step={1}
            value={pct === null ? 100 : pct}
            disabled={busy}
            aria-describedby="tempo-pct-hint"
            onChange={(event) => setPct(event.target.value)}
          />
          <button
            type="button"
            className="ss-secondary"
            disabled={!pcm || busy}
            onClick={() => setPct("50")}
          >
            Half time ÷2
          </button>
          <button
            type="button"
            className="ss-secondary"
            disabled={!pcm || busy}
            onClick={() => setPct("200")}
          >
            Double time ×2
          </button>
        </Field>
      </Fields>

      {speedInvalid ? (
        <p className="kb-error" role="alert" data-error="speed_range">
          {ERR_RANGE}
        </p>
      ) : null}
      {error ? (
        <div className="kb-errorbox" role="alert" data-error={error.kind}>
          <p className="kb-error">{error.message}</p>
        </div>
      ) : null}

      <dl className="kb-readout" data-tempo-readout>
        <div className="kb-read-item">
          <dt>Detected BPM</dt>
          <dd data-detected-bpm>{detected !== null ? String(detected) : "—"}</dd>
        </div>
        <div className="kb-read-item">
          <dt>New BPM</dt>
          <dd data-new-bpm>{newBpm !== null ? newBpm.toFixed(1) : "—"}</dd>
        </div>
        <div className="kb-read-item">
          <dt>Detected, half time</dt>
          <dd>{detected !== null ? (detected / 2).toFixed(1) : "—"}</dd>
        </div>
        <div className="kb-read-item">
          <dt>Detected, double time</dt>
          <dd>{detected !== null ? (detected * 2).toFixed(0) : "—"}</dd>
        </div>
        <div className="kb-read-item">
          <dt>New, half time</dt>
          <dd>{newBpm !== null ? (newBpm / 2).toFixed(1) : "—"}</dd>
        </div>
        <div className="kb-read-item">
          <dt>New, double time</dt>
          <dd>{newBpm !== null ? (newBpm * 2).toFixed(0) : "—"}</dd>
        </div>
      </dl>
      {detectedKey ? (
        <p className="kb-note" data-key-check>
          Key check: {detectedKey} — a tempo change never moves pitch, so this key is unchanged.
        </p>
      ) : null}

      <div className="kb-result-actions">
        <PrimaryAction
          type="button"
          onClick={() => void applyTempo()}
          disabled={!pcm || speedInvalid || busy}
          aria-disabled={!pcm || speedInvalid || busy ? "true" : undefined}
          hint={pcm ? undefined : "Choose an audio file above, then change the tempo"}
          data-jtbd-action="change-tempo"
        >
          {busy ? "Changing the tempo…" : "Change tempo"}
        </PrimaryAction>
      </div>

      {busy || stage ? (
        <div className="kb-progressline" role="status" aria-live="polite">
          <p className="kb-stage">{stage || "Working…"}</p>
          <div className="kb-progress" role="progressbar" aria-label={stage} aria-valuemin={0} aria-valuemax={100}>
            <div className="kb-progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        </div>
      ) : null}
    </div>
  );

  const resultNode = result ? (
    <div className="kb-result" data-tool-output="tempo-changed" aria-live="polite">
      <div className="kb-result-main">
        <p className="kb-result-name">{result.name}</p>
        <dl className="kb-readout">
          <div className="kb-read-item">
            <dt>Duration</dt>
            <dd>{fmtDuration(result.duration)}</dd>
          </div>
          <div className="kb-read-item">
            <dt>Speed</dt>
            <dd>{(result.speed * 100).toFixed(0)}%</dd>
          </div>
          <div className="kb-read-item">
            <dt>New BPM</dt>
            <dd>{result.newBpm !== null ? result.newBpm.toFixed(1) : "—"}</dd>
          </div>
        </dl>
      </div>
      {silent ? <p className="kb-note">This file carries no audible audio, so the tempo read is a silent read.</p> : null}
      <audio controls src={result.url} aria-label="Tempo-changed preview" style={{ width: "100%" }} />
      <div className="kb-result-actions">
        <a className="ss-secondary" href={result.url} download={result.name} data-tool-download="wav">
          Download the WAV
        </a>
        <span className="kb-note">16-bit WAV, pitch unchanged — the export finished before this appeared.</span>
      </div>
    </div>
  ) : undefined;

  return (
    <div
      className="kb-tempo"
      data-capability="tempo-changer"
      data-operation="tool-spec"
      data-state={state}
      data-error={state === "error" ? (speedInvalid ? "speed_range" : error?.kind) : undefined}
    >
      <ToolFrame
        id="tempo-frame"
        label="Music tempo changer"
        input={input}
        result={resultNode}
        state={state}
        error={state === "error" ? (speedInvalid ? "speed_range" : error?.kind ?? "process") : undefined}
      />
    </div>
  );
}

export { MusicTempoChanger };
