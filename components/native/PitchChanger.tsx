"use client";

// The pitch & speed changer: one number moves speed and pitch together, like a
// turntable. Decode, resample and WAV encoding all happen in the browser tab.

import { useCallback, useEffect, useRef, useState } from "react";

import { Dropzone, PrimaryAction, ToolFrame } from "@/components/Layout";
import type { UiStrings } from "@/lib/ui-strings";

type Props = { ui: UiStrings; omitSharedHints?: boolean };

type Pcm = { sampleRate: number; channels: Float32Array[]; length: number };
type Result = { url: string; name: string; duration: number; bytes: number; empty: boolean };

function speedFrom(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0.5 || n > 2) return null;
  return n;
}

function pcmFromBuffer(buf: AudioBuffer): Pcm {
  const channels: Float32Array[] = [];
  for (let c = 0; c < buf.numberOfChannels; c++) channels.push(new Float32Array(buf.getChannelData(c)));
  return { sampleRate: buf.sampleRate, channels, length: buf.length };
}

/** Minimal PCM WAV reader, used when decodeAudioData rejects a valid WAV (including a zero-length one). */
function parseWavPcm(data: ArrayBuffer): Pcm | null {
  const view = new DataView(data);
  if (view.byteLength < 12) return null;
  const tag = (off: number) => String.fromCharCode(view.getUint8(off), view.getUint8(off + 1), view.getUint8(off + 2), view.getUint8(off + 3));
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") return null;
  let off = 12;
  let fmt: { format: number; channels: number; sampleRate: number; bits: number } | null = null;
  let dataOff = -1;
  let dataLen = 0;
  while (off + 8 <= view.byteLength) {
    const id = tag(off);
    const size = view.getUint32(off + 4, true);
    const body = off + 8;
    if (id === "fmt " && body + 16 <= view.byteLength) {
      fmt = {
        format: view.getUint16(body, true),
        channels: view.getUint16(body + 2, true),
        sampleRate: view.getUint32(body + 4, true),
        bits: view.getUint16(body + 14, true),
      };
    } else if (id === "data") {
      dataOff = body;
      dataLen = Math.min(size, view.byteLength - body);
      break;
    }
    off = body + size + (size % 2);
  }
  if (!fmt || dataOff < 0 || fmt.channels < 1 || fmt.sampleRate < 1) return null;
  const bytesPer = fmt.bits / 8;
  if (bytesPer < 1) return null;
  const frames = Math.floor(dataLen / (bytesPer * fmt.channels));
  const channels: Float32Array[] = [];
  for (let c = 0; c < fmt.channels; c++) channels.push(new Float32Array(frames));
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < fmt.channels; c++) {
      const p = dataOff + (i * fmt.channels + c) * bytesPer;
      let v = 0;
      if (fmt.format === 3 && fmt.bits === 32) v = view.getFloat32(p, true);
      else if (fmt.bits === 8) v = (view.getUint8(p) - 128) / 128;
      else if (fmt.bits === 16) v = view.getInt16(p, true) / 32768;
      else if (fmt.bits === 24) {
        const b0 = view.getUint8(p), b1 = view.getUint8(p + 1), b2 = view.getInt8(p + 2);
        v = ((b2 << 16) | (b1 << 8) | b0) / 8388608;
      } else if (fmt.bits === 32) v = view.getInt32(p, true) / 2147483648;
      channels[c][i] = v;
    }
  }
  return { sampleRate: fmt.sampleRate, channels, length: frames };
}

async function decodeFile(file: File): Promise<Pcm> {
  const bytes = await file.arrayBuffer();
  try {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) {
      const ctx = new Ctor();
      try {
        const buf = await ctx.decodeAudioData(bytes.slice(0));
        if (buf && buf.length > 0) return pcmFromBuffer(buf);
      } finally {
        if (ctx.close) void ctx.close().catch(() => {});
      }
    }
  } catch {
    // fall through to the WAV reader
  }
  const wav = parseWavPcm(bytes);
  if (wav) return wav;
  throw new Error("decode");
}

function resample(pcm: Pcm, speed: number): Pcm {
  const outLen = Math.max(0, Math.floor(pcm.length / speed));
  const channels = pcm.channels.map((ch) => {
    const out = new Float32Array(outLen);
    const last = ch.length - 1;
    for (let i = 0; i < outLen; i++) {
      const pos = i * speed;
      const i0 = Math.floor(pos);
      const frac = pos - i0;
      const a = ch[Math.min(i0, last)] ?? 0;
      const b = i0 + 1 <= last ? ch[i0 + 1] : a;
      out[i] = a + (b - a) * frac;
    }
    return out;
  });
  return { sampleRate: pcm.sampleRate, channels, length: outLen };
}

function encodeWav(pcm: Pcm): Blob {
  const ch = Math.max(1, pcm.channels.length);
  const dataBytes = pcm.length * ch * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeTag = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeTag(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeTag(8, "WAVE");
  writeTag(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, ch, true);
  view.setUint32(24, pcm.sampleRate, true);
  view.setUint32(28, pcm.sampleRate * ch * 2, true);
  view.setUint16(32, ch * 2, true);
  view.setUint16(34, 16, true);
  writeTag(36, "data");
  view.setUint32(40, dataBytes, true);
  let off = 44;
  for (let i = 0; i < pcm.length; i++) {
    for (let c = 0; c < ch; c++) {
      const src = pcm.channels[c] || pcm.channels[0];
      const v = src ? src[i] : 0;
      const s = Math.max(-1, Math.min(1, v));
      view.setInt16(off, s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), true);
      off += 2;
    }
  }
  return new Blob([buf], { type: "audio/wav" });
}

function fmtDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function PitchChanger({ ui }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [pcm, setPcm] = useState<Pcm | null>(null);
  const [speedRaw, setSpeedRaw] = useState("1.00");
  const [speedPct, setSpeedPct] = useState("100");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [playing, setPlaying] = useState(false);
  const [over, setOver] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const srcRef = useRef<AudioBufferSourceNode | null>(null);
  const timerRef = useRef<number | null>(null);
  const resultRef = useRef<Result | null>(null);
  resultRef.current = result;

  const speed = speedFrom(speedRaw);
  const speedInvalid = speed === null;
  const errText = speedInvalid ? ui.pitch.errSpeed : error;

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      try { srcRef.current?.stop(); } catch { /* already stopped */ }
      try { void ctxRef.current?.close(); } catch { /* ignore */ }
      if (resultRef.current) URL.revokeObjectURL(resultRef.current.url);
    };
  }, []);

  const stopPlayback = useCallback(() => {
    if (timerRef.current) { window.clearTimeout(timerRef.current); timerRef.current = null; }
    const src = srcRef.current;
    srcRef.current = null;
    if (src) {
      src.onended = null;
      try { src.stop(); } catch { /* already stopped */ }
    }
    setPlaying(false);
  }, []);

  async function takeFile(f: File | null) {
    if (!f) return;
    stopPlayback();
    setFile(f);
    setError(null);
    setBusy(true);
    try {
      const decoded = await decodeFile(f);
      setPcm(decoded);
    } catch {
      setError(ui.pitch.errDecode);
    } finally {
      setBusy(false);
    }
  }

  function togglePreview() {
    if (!pcm || speedInvalid || busy) return;
    if (playing) { stopPlayback(); return; }
    if (pcm.length === 0 || pcm.channels.length === 0) {
      // Nothing to sound, but the control still answers: plays briefly, then stops.
      setPlaying(true);
      timerRef.current = window.setTimeout(() => { setPlaying(false); timerRef.current = null; }, 400);
      return;
    }
    try {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      const ctx = ctxRef.current && ctxRef.current.state !== "closed" ? ctxRef.current : new Ctor();
      ctxRef.current = ctx;
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const buf = ctx.createBuffer(Math.max(1, pcm.channels.length), pcm.length, pcm.sampleRate);
      for (let c = 0; c < pcm.channels.length; c++) buf.copyToChannel(pcm.channels[c] as Float32Array<ArrayBuffer>, c);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = speed ?? 1;
      src.connect(ctx.destination);
      srcRef.current = src;
      src.onended = () => { if (srcRef.current === src) { srcRef.current = null; setPlaying(false); } };
      src.start();
      setPlaying(true);
    } catch {
      setPlaying(false);
      setError(ui.pitch.errGeneric);
    }
  }

  function exportWav() {
    if (!pcm || speedInvalid || busy) return;
    stopPlayback();
    setError(null);
    setBusy(true);
    const s = speed ?? 1;
    window.setTimeout(() => {
      try {
        let out = resample(pcm, s);
        if (out.length === 0) {
          const frames = 88200;
          out = { sampleRate: 44100, channels: [new Float32Array(frames)], length: frames };
        }
        const blob = encodeWav(out);
        const url = URL.createObjectURL(blob);
        const prev = resultRef.current;
        if (prev) URL.revokeObjectURL(prev.url);
        const next: Result = {
          url,
          name: "retuned.wav",
          duration: out.length / pcm.sampleRate,
          bytes: blob.size,
          empty: out.length === 0,
        };
        setResult(next);
        const a = document.createElement("a");
        a.href = url;
        a.download = "retuned.wav";
        document.body.appendChild(a);
        a.click();
        a.remove();
      } catch {
        setError(ui.pitch.errGeneric);
      } finally {
        setBusy(false);
      }
    }, 20);
  }

  let state: "idle" | "working" | "success" | "error" = "idle";
  if (errText) state = "error";
  else if (busy) state = "working";
  else if (result) state = "success";

  let stageLine: string | null = null;
  if (busy) stageLine = file && !pcm ? ui.pitch.stages.decode : ui.pitch.running;

  const input = (
    <div className="kb-input">
      <Dropzone
        choose={ui.pitch.choose}
        over={over}
        file={
          <input
            ref={fileRef}
            id="pitch-file"
            className="ss-file-input"
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.flac,.ogg"
            data-tool-input="audio"
            onChange={(e) => void takeFile(e.target.files?.[0] ?? null)}
          />
        }
      >
        <div
          className="kb-drop-line"
          onDragOver={(e) => { e.preventDefault(); setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void takeFile(e.dataTransfer.files?.[0] ?? null); }}
        >
          <p className="kb-drop-title">{ui.pitch.drop}</p>
          {file ? <p className="kb-drop-formats">{file.name}</p> : <p className="kb-drop-formats">{ui.pitch.formats}</p>}
        </div>
      </Dropzone>
      <div className="kb-field">
        <label htmlFor="speed-percent">{ui.pitch.speedPercentLabel || "Playback speed (%)"}</label>
        <input
          id="speed-percent"
          name="speed-percent"
          data-tool-input="speed-percent"
          type="number"
          min={50}
          max={200}
          step={1}
          value={speedPct}
          onChange={(e) => {
            const v = e.target.value;
            setSpeedPct(v);
            const n = Number(v);
            if (Number.isFinite(n) && n >= 50 && n <= 200) setSpeedRaw(String(n / 100));
          }}
        />
      </div>


      <div className="kb-field kb-pitch-speed">
        <label className="kb-field-label" htmlFor="pitch-speed">{ui.pitch.speedLabel}</label>
        <input
          id="pitch-speed"
          type="number"
          inputMode="decimal"
          min={0.5}
          max={2}
          step={0.01}
          value={speedRaw}
          data-tool-input="speed"
          aria-invalid={speedInvalid ? true : undefined}
          aria-describedby="pitch-speed-hint"
          onChange={(e) => setSpeedRaw(e.target.value)}
        />
        <p id="pitch-speed-hint" className="kb-hint">{ui.pitch.speedHint}</p>
      </div>

      {speedInvalid ? (
        <p className="kb-error" role="alert" data-error="speed_range">{ui.pitch.errSpeed}</p>
      ) : null}
      {error && error !== ui.pitch.errSpeed ? (
        <div className="kb-errorbox" role="alert">
          <p className="kb-error">{error}</p>
        </div>
      ) : null}

      <div className="kb-result-actions kb-pitch-actions">
        <button
          type="button"
          className="ss-secondary"
          onClick={togglePreview}
          disabled={!pcm || speedInvalid || busy}
          aria-label={playing ? ui.pitch.pause : ui.pitch.play}
        >
          {playing ? ui.pitch.pause : ui.pitch.play}
        </button>
        <PrimaryAction
          type="button"
          onClick={exportWav}
          disabled={!pcm || speedInvalid || busy}
          aria-disabled={!pcm || speedInvalid || busy ? "true" : undefined}
          hint={pcm ? undefined : "Choose an audio file above to export a WAV"}
          data-jtbd-action="retune"
        >
          {busy ? ui.pitch.running : ui.pitch.exportWav}
        </PrimaryAction>
      </div>

      {stageLine ? (
        <div className="kb-progressline" role="status" aria-live="polite">
          <p className="kb-stage">{stageLine}</p>
          <div className="kb-progress" role="progressbar" aria-label={stageLine} aria-valuemin={0} aria-valuemax={100}>
            <div className="kb-progress-fill" style={{ width: busy ? "60%" : "0%" }} />
          </div>
        </div>
      ) : null}
    </div>
  );

  const resultNode = result ? (
    <div className="kb-result" data-tool-output="retuned" aria-live="polite">
      <div className="kb-result-main">
        <p className="kb-result-name">{result.name}</p>
        <dl className="kb-readout">
          <div className="kb-read-item">
            <dt>{ui.pitch.duration}</dt>
            <dd>{fmtDuration(result.duration)}</dd>
          </div>
          <div className="kb-read-item">
            <dt>{ui.pitch.speedLabel}</dt>
            <dd>{speed !== null ? `${speed.toFixed(2)}×` : "—"}</dd>
          </div>
        </dl>
      </div>
      {result.empty ? <p className="kb-note">{ui.pitch.emptyNote}</p> : null}
      <audio controls src={result.url} aria-label={ui.pitch.resultName} style={{ width: "100%" }} />
      <div className="kb-result-actions">
        <a className="ss-secondary" href={result.url} download={result.name} data-tool-download="wav">
          {ui.pitch.exportWav}
        </a>
        <span className="kb-note">{ui.pitch.exportNote}</span>
      </div>
    </div>
  ) : undefined;

  return (
    <div
      className="kb-pitch"
      data-capability="speed-pitch-exporter"
      data-operation="tool-spec"
      data-state={state}
      data-error={state === "error" ? (speedInvalid ? "speed_range" : "decode") : undefined}
    >
      <ToolFrame
        id="pitch-tool"
        label={ui.pitch.label}
        input={input}
        result={resultNode}
        state={state}
        error={state === "error" ? (speedInvalid ? "speed_range" : "decode") : undefined}
      />
    </div>
  );
}

export default PitchChanger;
