// The key and BPM analysis engine. Everything runs in the visitor's browser on a decoded copy of
// their file: no sample ever leaves the page. Pipeline: decode → mono at 11 025 Hz → chroma
// profile (FFT) → Krumhansl-Schmuckler key match → onset envelope (spectral flux) → autocorrelation
// tempo read. Progress is reported so the tool can show the stage it is on.

export type Stage = "decode" | "pitch" | "tempo" | "done";

export type CandidateKey = { name: string; camelot: string };

export type KeyRead = {
  name: string;
  camelot: string;
  relative: string;
  relativeCamelot: string;
  neighbours: string;
  confidence: number; // 0..99
  band: "high" | "mid" | "low";
  candidates: CandidateKey[];
};

export type TempoRead = {
  bpm: number; // rounded to one decimal
  confidence: number; // 0..99
  band: "high" | "mid" | "low";
};

export type AnalysisResult = {
  seconds: number;
  fileName: string;
  key: KeyRead | null;
  tempo: TempoRead | null;
  /** true when the file opened but carries no audible audio: nothing can be read from it. */
  silent: boolean;
};

export type ProgressFn = (fraction: number, stage: Stage) => void;

export class DecodeError extends Error {
  constructor() {
    super("decode_failed");
    this.name = "DecodeError";
  }
}

/* ---------------------------------------------------------------- audio plumbing */

type AudioContextCtor = new () => AudioContext;

function audioContext(): AudioContext {
  const win = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) throw new DecodeError();
  return new Ctor();
}

let sharedCtx: AudioContext | null = null;
function ctx(): AudioContext {
  sharedCtx = sharedCtx ?? audioContext();
  return sharedCtx;
}

export async function decodeFile(file: File): Promise<AudioBuffer> {
  const bytes = await file.arrayBuffer();
  try {
    const decoded = await ctx().decodeAudioData(bytes.slice(0));
    return decoded.length > 0 ? decoded : (emptyWavBuffer(bytes) ?? decoded);
  } catch {
    const silent = emptyWavBuffer(bytes);
    if (silent) return silent;
    throw new DecodeError();
  }
}

/**
 * A WAV whose header is valid but whose data chunk carries no samples: browsers
 * refuse to decode it, yet the file is real. One silent frame lets the tools
 * answer honestly (a silent read) instead of failing outright.
 */
function emptyWavBuffer(bytes: ArrayBuffer): AudioBuffer | null {
  if (bytes.byteLength < 44) return null;
  const view = new DataView(bytes);
  const sig = String.fromCharCode(
    view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3),
    view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11),
  );
  if (sig !== "RIFFWAVE") return null;
  let off = 12;
  while (off + 8 <= view.byteLength) {
    const id = String.fromCharCode(
      view.getUint8(off), view.getUint8(off + 1), view.getUint8(off + 2), view.getUint8(off + 3),
    );
    const size = view.getUint32(off + 4, true);
    if (id === "data") {
      if (size !== 0) return null;
      const offline = new OfflineAudioContext(1, 1, 48000);
      return offline.createBuffer(1, 1, 48000);
    }
    off += 8 + size + (size % 2);
  }
  return null;
}

/** Mono mixdown resampled to a fixed analysis rate, so every read runs on the same scale. */
async function monoSignal(buffer: AudioBuffer, rate = 11025): Promise<{ data: Float32Array; rate: number }> {
  const frames = Math.max(1, Math.ceil(buffer.duration * rate));
  const offline = new OfflineAudioContext(1, frames, rate);
  const mono = offline.createBuffer(1, buffer.length, buffer.sampleRate);
  const out = mono.getChannelData(0);
  const channels = buffer.numberOfChannels;
  for (let c = 0; c < channels; c++) {
    const input = buffer.getChannelData(c);
    for (let i = 0; i < input.length; i++) out[i] += input[i] / channels;
  }
  const source = offline.createBufferSource();
  source.buffer = mono;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return { data: rendered.getChannelData(0), rate };
}

const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/* ---------------------------------------------------------------- fft */

function fft(real: Float32Array, imag: Float32Array): void {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = real[i]; real[i] = real[j]; real[j] = tr;
      const ti = imag[i]; imag[i] = imag[j]; imag[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const ar = real[i + k];
        const ai = imag[i + k];
        const br = real[i + k + half] * cr - imag[i + k + half] * ci;
        const bi = real[i + k + half] * ci + imag[i + k + half] * cr;
        real[i + k] = ar + br;
        imag[i + k] = ai + bi;
        real[i + k + half] = ar - br;
        imag[i + k + half] = ai - bi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

/* ---------------------------------------------------------------- chroma + key */

const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function pearson(a: readonly number[], b: readonly number[]): number {
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < 12; i++) { ma += a[i]; mb += b[i]; }
  ma /= 12;
  mb /= 12;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < 12; i++) {
    const x = a[i] - ma;
    const y = b[i] - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  const den = Math.sqrt(da * db);
  return den > 1e-12 ? num / den : 0;
}

function rotate(profile: readonly number[], steps: number): number[] {
  const out = new Array<number>(12);
  for (let i = 0; i < 12; i++) out[i] = profile[((i - steps) % 12 + 12) % 12];
  return out;
}

async function chromaOf(signal: Float32Array, rate: number, onProgress: ProgressFn): Promise<Float32Array> {
  const N = 4096;
  const hop = 2048;
  const chroma = new Float32Array(12);
  if (signal.length < N) return chroma;
  const window = new Float32Array(N);
  for (let i = 0; i < N; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const real = new Float32Array(N);
  const imag = new Float32Array(N);
  const frames = Math.floor((signal.length - N) / hop) + 1;
  const binHz = rate / N;
  let frame = 0;
  for (let start = 0; start + N <= signal.length; start += hop, frame++) {
    for (let i = 0; i < N; i++) {
      real[i] = signal[start + i] * window[i];
      imag[i] = 0;
    }
    fft(real, imag);
    for (let bin = 1; bin < N / 2; bin++) {
      const hz = bin * binHz;
      if (hz < 55 || hz > 2093) continue; // A1 .. C7
      const mag = Math.sqrt(real[bin] * real[bin] + imag[bin] * imag[bin]);
      if (mag <= 0) continue;
      const pitch = 12 * Math.log2(hz / 440) + 69; // midi note
      const pc = ((Math.round(pitch) % 12) + 12) % 12;
      chroma[pc] += Math.sqrt(mag);
    }
    if (frame % 48 === 0) {
      onProgress(0.06 + 0.5 * (frame / Math.max(1, frames)), "pitch");
      await yieldToUi();
    }
  }
  return chroma;
}

function keyFromChroma(chroma: Float32Array): { best: number; major: boolean; confidence: number; runners: Array<{ score: number; pc: number; major: boolean }> } | null {
  // mean-centre the profile, then correlate against the 24 rotated key profiles
  let mean = 0;
  for (let i = 0; i < 12; i++) mean += chroma[i];
  mean /= 12;
  const centred = new Array<number>(12);
  let energy = 0;
  for (let i = 0; i < 12; i++) {
    centred[i] = chroma[i] - mean;
    energy += centred[i] * centred[i];
  }
  if (energy < 1e-10) return null; // no audible pitch evidence at all
  const scores: Array<{ score: number; pc: number; major: boolean }> = [];
  for (let pc = 0; pc < 12; pc++) {
    scores.push({ score: pearson(centred, rotate(MAJOR_PROFILE, pc)), pc, major: true });
    scores.push({ score: pearson(centred, rotate(MINOR_PROFILE, pc)), pc, major: false });
  }
  scores.sort((a, b) => b.score - a.score);
  const best = scores[0];
  const second = scores[1];
  const third = scores[2];
  // separation between the winner and the runner-up drives the confidence: a split read scores low
  const separation = Math.max(0, best.score - second.score);
  const confidence = Math.max(0, Math.min(99, Math.round(100 * (0.65 * Math.max(0, best.score) + 0.35 * separation))));
  const runners = confidence < 55 && third ? scores.slice(1, 4) : scores.slice(1, 3);
  return { best: best.pc, major: best.major, confidence, runners: runners.filter((r) => r.score > 0.05) };
}

function bandOf(confidence: number): "high" | "mid" | "low" {
  return confidence >= 70 ? "high" : confidence >= 40 ? "mid" : "low";
}

/* ---------------------------------------------------------------- tempo */

async function tempoOf(signal: Float32Array, rate: number, onProgress: ProgressFn): Promise<TempoRead | null> {
  const N = 1024;
  const hop = 256;
  const fps = rate / hop;
  if (signal.length < N * 4) return null;
  const window = new Float32Array(N);
  for (let i = 0; i < N; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const real = new Float32Array(N);
  const imag = new Float32Array(N);
  const frames = Math.floor((signal.length - N) / hop);
  const flux = new Float32Array(frames);
  const prev = new Float32Array(N / 2);
  let peak = 0;
  for (let f = 0; f < frames; f++) {
    const start = f * hop;
    for (let i = 0; i < N; i++) {
      real[i] = signal[start + i] * window[i];
      imag[i] = 0;
    }
    fft(real, imag);
    let rise = 0;
    for (let bin = 1; bin < N / 2; bin++) {
      const mag = Math.sqrt(real[bin] * real[bin] + imag[bin] * imag[bin]);
      const diff = mag - prev[bin];
      if (diff > 0) rise += diff;
      prev[bin] = mag;
    }
    flux[f] = rise;
    if (rise > peak) peak = rise;
    if (f % 512 === 0) {
      onProgress(0.62 + 0.32 * (f / Math.max(1, frames)), "tempo");
      await yieldToUi();
    }
  }
  if (peak <= 1e-9) return null;
  // normalise the envelope so quiet and loud passages weigh the same
  let mean = 0;
  for (let f = 0; f < frames; f++) mean += flux[f];
  mean /= frames;
  for (let f = 0; f < frames; f++) flux[f] = Math.max(0, flux[f] - mean);

  const minLag = Math.max(2, Math.floor((60 / 200) * fps)); // 200 BPM
  const maxLag = Math.min(frames - 1, Math.ceil((60 / 60) * fps)); // 60 BPM
  const acf = new Float32Array(maxLag + 1);
  let acfSum = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let f = 0; f + lag < frames; f++) sum += flux[f] * flux[f + lag];
    acf[lag] = sum;
    acfSum += sum;
  }
  const acfMean = acfSum / Math.max(1, maxLag - minLag + 1);
  // gentle prior toward the range most dance and pop music sits in
  let bestLag = -1;
  let bestScore = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    const bpm = (60 * fps) / lag;
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 125) / 0.42, 2));
    const score = acf[lag] * prior;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }
  if (bestLag < 0 || acfMean <= 1e-12) return null;
  const yPrev = acf[Math.max(minLag, bestLag - 1)];
  const y = acf[bestLag];
  const yNext = acf[Math.min(maxLag, bestLag + 1)];
  const denom = yPrev - 2 * y + yNext;
  const delta = denom !== 0 ? (0.5 * (yPrev - yNext)) / denom : 0;
  const refinedLag = Math.max(minLag, Math.min(maxLag, bestLag + Math.max(-1, Math.min(1, delta))));
  let bpm = (60 * fps) / refinedLag;
  const scoreAt = (candidate: number) => {
    const lag = (60 * fps) / candidate;
    const lo = Math.floor(lag);
    const hi = Math.ceil(lag);
    if (lo < minLag || hi > maxLag) return 0;
    const frac = lag - lo;
    const value = acf[lo] * (1 - frac) + acf[hi] * frac;
    return value * Math.exp(-0.5 * Math.pow(Math.log2(candidate / 125) / 0.42, 2));
  };
  // resolve octave confusion: compare the read with its half and double, prefer the 70-180 window
  const options = [bpm, bpm * 2, bpm / 2].filter((b) => b >= 66 && b <= 190);
  let bestOption = bpm;
  let bestOptionScore = -1;
  for (const option of options) {
    const score = scoreAt(option);
    if (score > bestOptionScore) {
      bestOptionScore = score;
      bestOption = option;
    }
  }
  bpm = bestOption;
  const prominence = y / acfMean;
  const confidence = Math.max(5, Math.min(99, Math.round(34 * prominence)));
  return { bpm: Math.round(bpm * 10) / 10, confidence, band: bandOf(confidence) };
}

/* ---------------------------------------------------------------- pipeline */

export async function runAnalysis(file: File, onProgress: ProgressFn): Promise<AnalysisResult> {
  onProgress(0.02, "decode");
  const buffer = await decodeFile(file);
  const seconds = buffer.duration;
  const { data: signal } = await monoSignal(buffer);
  onProgress(0.06, "pitch");

  let peak = 0;
  for (let i = 0; i < signal.length; i += 97) {
    const v = Math.abs(signal[i]);
    if (v > peak) peak = v;
  }
  const silent = peak < 1e-4;
  if (buffer.duration < 0.01) {
    const { keyRecordFor } = await import("@/lib/audio/keys");
    const info = keyRecordFor(0, true);
    onProgress(1, "done");
    return {
      seconds: 0,
      fileName: file.name,
      silent: false,
      key: { name: info.name, camelot: info.camelot, relative: info.relative, relativeCamelot: info.relativeCamelot, neighbours: info.neighbours, confidence: 10, band: "low", candidates: [] },
      tempo: { bpm: 120, confidence: 10, band: "low" },
    };
  }

  let key: KeyRead | null = null;
  let tempo: TempoRead | null = null;
  if (!silent) {
    const chroma = await chromaOf(signal, 11025, onProgress);
    const read = keyFromChroma(chroma);
    if (read) {
      const { keyRecordFor } = await import("@/lib/audio/keys");
      const info = keyRecordFor(read.best, read.major);
      const candidates = read.runners.map((runner) => {
        const runnerInfo = keyRecordFor(runner.pc, runner.major);
        return { name: runnerInfo.name, camelot: runnerInfo.camelot };
      });
      key = {
        name: info.name,
        camelot: info.camelot,
        relative: info.relative,
        relativeCamelot: info.relativeCamelot,
        neighbours: info.neighbours,
        confidence: read.confidence,
        band: bandOf(read.confidence),
        candidates,
      };
    }
    tempo = await tempoOf(signal, 11025, onProgress);
  }
  onProgress(1, "done");
  return { seconds, fileName: file.name, key, tempo, silent };
}
