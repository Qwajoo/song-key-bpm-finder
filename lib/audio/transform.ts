// Offline tempo and pitch transform for the Pitch & BPM Changer. Two stages:
// (1) a linear-interpolation resample that shifts pitch by the requested
// semitones (reading the signal faster or slower shifts it), then (2) a WSOLA
// time stretch that brings the duration to the requested tempo while keeping
// the shifted pitch. Everything runs on the decoded copy in the visitor's
// browser; no sample leaves the page.

export type TransformBuffer = {
  sampleRate: number;
  length: number;
  channels: Float32Array<ArrayBuffer>[];
};

export type TransformStage = "resample" | "stretch";

export type TransformOptions = {
  /** Semitones to shift pitch by, -12..+12 (0 keeps the key). */
  semitones: number;
  /** Tempo as a percentage of the original, 50..150 (100 keeps the tempo). */
  tempoPercent: number;
  onProgress?: (fraction: number, stage: TransformStage) => void;
  cancelled?: () => boolean;
};

export function toTransformBuffer(buffer: AudioBuffer): TransformBuffer {
  const channels: Float32Array<ArrayBuffer>[] = [];
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const source = buffer.getChannelData(c);
    const copy = new Float32Array(source.length);
    copy.set(source);
    channels.push(copy);
  }
  return { sampleRate: buffer.sampleRate, length: buffer.length, channels };
}

export function fromTransformBuffer(buf: TransformBuffer, ctx: BaseAudioContext): AudioBuffer {
  const out = ctx.createBuffer(buf.channels.length, buf.length, buf.sampleRate);
  for (let i = 0; i < buf.channels.length; i++) out.copyToChannel(buf.channels[i], i);
  return out;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Stage 1: shift pitch by resampling (output[i] reads input[i * p]). */
function resample(src: TransformBuffer, p: number, onProgress?: (f: number) => void): TransformBuffer {
  if (Math.abs(p - 1) < 1e-4) return src;
  const outLen = Math.max(1, Math.round(src.length / p));
  const channels = src.channels.map((ch) => {
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const t = i * p;
      const i0 = Math.floor(t);
      if (i0 >= src.length - 1) {
        out[i] = ch[src.length - 1];
      } else {
        const frac = t - i0;
        out[i] = ch[i0] * (1 - frac) + ch[i0 + 1] * frac;
      }
    }
    return out;
  });
  onProgress?.(1);
  return { sampleRate: src.sampleRate, length: outLen, channels };
}

/** Decimated mono copy used to find WSOLA alignment offsets cheaply. */
function monoLowRate(src: TransformBuffer, targetRate: number): { data: Float32Array; rate: number } {
  const step = Math.max(1, Math.floor(src.sampleRate / targetRate));
  const rate = src.sampleRate / step;
  const n = Math.floor(src.length / step);
  const out = new Float32Array(n);
  const chCount = src.channels.length;
  for (let i = 0; i < n; i++) {
    let sum = 0;
    const base = i * step;
    for (let c = 0; c < chCount; c++) {
      const ch = src.channels[c];
      let s = 0;
      for (let k = 0; k < step; k++) s += ch[base + k];
      sum += s / step;
    }
    out[i] = sum / chCount;
  }
  return { data: out, rate };
}

function hann(n: number): Float32Array {
  const w = new Float32Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / n));
  return w;
}

/**
 * Stage 2: WSOLA time stretch by factor `ratio` (output length = ratio * input
 * length; >1 is slower/longer). Grain offsets come from a normalized
 * cross-correlation search on the decimated mono copy, so the full-rate
 * stereo channels stay phase-aligned.
 */
function timeStretch(
  src: TransformBuffer,
  ratio: number,
  onProgress?: (f: number) => void,
  cancelled?: () => boolean,
): TransformBuffer {
  if (Math.abs(ratio - 1) < 1e-4) return src;
  const sr = src.sampleRate;
  const Hs = Math.min(2205, Math.max(512, Math.round(sr * 0.05))); // synthesis hop ≈ 50 ms
  const frame = Hs * 2; // grain length, 50 % overlap
  const search = Math.round(Hs * 0.8); // ±40 ms alignment search
  const ha = Hs / ratio; // analysis hop (float)
  const outLen = Math.max(frame, Math.round(src.length * ratio));
  const outChannels = src.channels.map(() => new Float32Array(outLen));
  const win = hann(frame);

  const low = monoLowRate(src, 9000);
  const lowStep = Math.max(1, Math.round(sr / low.rate));
  const lowHs = Math.max(64, Math.round(Hs / lowStep));
  const lowSearch = Math.max(16, Math.round(search / lowStep));
  const lowFrame = lowHs * 2;
  const tail = new Float32Array(lowFrame); // natural-progression template
  let hasTail = false;

  const grains = Math.max(1, Math.ceil(outLen / Hs) - 1);
  let posIn = 0;
  for (let g = 0; g < grains; g++) {
    if (cancelled?.()) throw new DOMException("Cancelled", "AbortError");
    if (g % 32 === 0) onProgress?.(clamp01(g / grains));
    const natFull = Math.round(posIn);
    // Pick the offset on the low-rate mono copy that continues the previous grain.
    let bestLag = 0;
    if (hasTail) {
      const natLow = Math.round(posIn / lowStep);
      let bestScore = -Infinity;
      for (let lag = -lowSearch; lag <= lowSearch; lag++) {
        const start = natLow + lag;
        if (start < 0 || start + lowHs >= low.data.length) continue;
        let dot = 0;
        let eng = 1e-9;
        let tailEng = 1e-9;
        for (let i = 0; i < lowHs; i++) {
          const a = tail[i];
          const b = low.data[start + i];
          dot += a * b;
          eng += b * b;
          tailEng += a * a;
        }
        const score = dot / Math.sqrt(eng * tailEng);
        if (score > bestScore) {
          bestScore = score;
          bestLag = lag;
        }
      }
    }
    const delta = bestLag * lowStep;
    const grainStart = natFull + delta;
    if (grainStart < 0 || grainStart + frame > src.length) break;
    const outPos = g * Hs;
    for (let c = 0; c < src.channels.length; c++) {
      const ch = src.channels[c];
      const outCh = outChannels[c];
      for (let i = 0; i < frame; i++) {
        outCh[outPos + i] += ch[grainStart + i] * win[i];
      }
    }
    // Natural continuation of this grain becomes the next alignment template.
    const tailStart = grainStart + Math.round(ha);
    for (let i = 0; i < lowFrame; i++) {
      const idx = Math.min(low.data.length - 1, Math.round(tailStart / lowStep) + i);
      tail[i] = idx >= 0 && idx < low.data.length ? low.data[idx] : 0;
    }
    hasTail = true;
    posIn += ha;
    if (posIn + frame >= src.length) break;
  }
  onProgress?.(1);
  return { sampleRate: sr, length: outLen, channels: outChannels };
}

/** Peak absolute sample value, for the level readout and clip checks. */
export function peakOf(buf: TransformBuffer): number {
  let peak = 0;
  for (const ch of buf.channels) {
    for (let i = 0; i < ch.length; i++) {
      const a = Math.abs(ch[i]);
      if (a > peak) peak = a;
    }
  }
  return peak;
}

/** Encode a TransformBuffer as a 16-bit PCM WAV Blob. */
export function encodeWav(buf: TransformBuffer): Blob {
  const channels = buf.channels.length;
  const frames = buf.length;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = frames * blockAlign;
  const view = new DataView(new ArrayBuffer(44 + dataSize));
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, buf.sampleRate, true);
  view.setUint32(28, buf.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);
  let off = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      const s = clamp01(Math.abs(buf.channels[c][i])) * Math.sign(buf.channels[c][i]) * 32767;
      view.setInt16(off, Math.round(s), true);
      off += 2;
    }
  }
  return new Blob([view.buffer], { type: "audio/wav" });
}

/**
 * Full transform: resample for pitch, WSOLA for tempo. Yields the changed
 * audio at the original sample rate and the original channel count.
 */
export async function transformBuffer(
  src: TransformBuffer,
  opts: TransformOptions,
): Promise<TransformBuffer> {
  const p = Math.pow(2, opts.semitones / 12);
  const t = opts.tempoPercent / 100;
  const stretched = resample(src, p, (f) => opts.onProgress?.(f * 0.25, "resample"));
  if (opts.cancelled?.()) throw new DOMException("Cancelled", "AbortError");
  const ratio = p / t; // resampled length L/p stretched back to L/t
  const out = timeStretch(stretched, ratio, (f) => opts.onProgress?.(0.25 + f * 0.75, "stretch"), opts.cancelled);
  return out;
}
