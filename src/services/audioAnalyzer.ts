import {
  CanonicalKey,
  ChordEvent,
  ChordQuality,
  LyricLine,
  SeparatedStemsBuffers,
  SongSection,
} from '@/src/types/studio';
import { ALL_KEYS, semitoneOffsetToDegree } from '@/src/utils/musicTheory';

export interface AnalyzedSongResult {
  durationSec: number;
  bpm: number;
  originalKey: CanonicalKey;
  beatTimes: number[];
  chords: ChordEvent[];
  lyrics: LyricLine[];
  sections: SongSection[];
  isLocalDspAnalysis: boolean;
}

export interface AnalyzeAudioInput {
  title: string;
  file?: File;
  decodedBuffer?: AudioBuffer;
  stems?: SeparatedStemsBuffers;
}

// Krumhansl-Schmuckler major key profile for tonic estimation
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];

// Gospel chord templates (12 pitch classes relative to chord root)
const RAW_CHORD_TEMPLATES: Array<{ quality: ChordQuality; weights: number[] }> = [
  { quality: 'maj', weights: [1.0, 0, 0, 0, 0.86, 0, 0, 0.9, 0, 0, 0, 0] },
  { quality: 'min', weights: [1.0, 0, 0, 0.86, 0, 0, 0, 0.9, 0, 0, 0, 0] },
  { quality: 'maj7', weights: [1.0, 0, 0, 0, 0.8, 0, 0, 0.82, 0, 0, 0, 0.56] },
  { quality: 'min7', weights: [1.0, 0, 0, 0.8, 0, 0, 0, 0.82, 0, 0, 0.56, 0] },
  { quality: '7', weights: [1.0, 0, 0, 0, 0.8, 0, 0, 0.82, 0, 0, 0.62, 0] },
  { quality: 'sus4', weights: [1.0, 0, 0, 0, 0, 0.84, 0, 0.88, 0, 0, 0, 0] },
  { quality: '6', weights: [1.0, 0, 0, 0, 0.8, 0, 0, 0.78, 0, 0.52, 0, 0] },
  { quality: 'dim', weights: [1.0, 0, 0, 0.84, 0, 0, 0.86, 0, 0, 0, 0, 0] },
];

const CHORD_TEMPLATES: Array<{ quality: ChordQuality; weights: number[]; norm: number }> =
  RAW_CHORD_TEMPLATES.map((tpl) => ({
    ...tpl,
    norm: Math.sqrt(tpl.weights.reduce((acc, w) => acc + w * w, 0)),
  }));

const NUM_STATES = 12 * CHORD_TEMPLATES.length;

function mixToMono(buf: AudioBuffer): Float32Array {
  const len = buf.length;
  const mono = new Float32Array(len);
  const ch0 = buf.getChannelData(0);
  if (buf.numberOfChannels > 1) {
    const ch1 = buf.getChannelData(1);
    for (let i = 0; i < len; i++) {
      mono[i] = (ch0[i] + ch1[i]) * 0.5;
    }
  } else {
    mono.set(ch0);
  }
  return mono;
}

/**
 * Hann-windowed Goertzel power for a target frequency over a mono signal slice.
 */
function goertzelPowerWindowed(
  samples: Float32Array,
  start: number,
  len: number,
  sampleRate: number,
  freq: number,
  stride = 1
): number {
  const effSr = sampleRate / stride;
  const omega = (2 * Math.PI * freq) / effSr;
  const coeff = 2 * Math.cos(omega);
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  const count = Math.floor(Math.min(len, samples.length - start) / stride);
  if (count < 16) return 0;

  const invDenom = (2 * Math.PI) / (count - 1);
  for (let i = 0; i < count; i++) {
    const win = 0.5 * (1 - Math.cos(i * invDenom));
    const sample = samples[start + i * stride] * win;
    s0 = sample + coeff * s1 - s2;
    s2 = s1;
    s1 = s0;
  }
  return Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2);
}

/**
 * Computes a dual-register chromagram (separate bass C1..B2 + harmony C3..B5)
 * skipping the initial post-beat transient so drum/attack noise never skews pitch.
 */
function computeDualChroma(
  samples: Float32Array,
  sampleRate: number,
  startSec: number,
  endSec: number
): { bass: number[]; harmony: number[]; combined: number[]; energy: number } {
  const bass = new Array<number>(12).fill(0);
  const harmony = new Array<number>(12).fill(0);
  const dur = endSec - startSec;
  // Skip first ~45ms transient edge inside longer beats
  const trim = dur > 0.25 ? Math.min(0.045, dur * 0.12) : 0;
  const startIdx = Math.max(0, Math.floor((startSec + trim) * sampleRate));
  const endIdx = Math.min(samples.length, Math.floor((endSec - trim * 0.35) * sampleRate));
  const totalLen = endIdx - startIdx;
  if (totalLen < 256) {
    return { bass, harmony, combined: new Array<number>(12).fill(0), energy: 0 };
  }

  // Cap analysis window to ~0.75s centered inside the beat for tight responsiveness & speed
  const maxWin = Math.min(totalLen, Math.floor(sampleRate * 0.75));
  const winStart = startIdx + Math.floor((totalLen - maxWin) / 2);

  // Compute slice RMS energy for weighting key estimation and low-energy rests
  let rmsSum = 0;
  for (let i = winStart; i < winStart + maxWin; i += 4) {
    const v = samples[i];
    rmsSum += v * v;
  }
  const energy = Math.sqrt(rmsSum / Math.max(1, maxWin / 4));

  // Stride=2 (~22kHz effective SR) gives identical accuracy up to 1kHz+ at 2x speed!
  const stride = sampleRate >= 40000 ? 2 : 1;

  for (let pc = 0; pc < 12; pc++) {
    let bassPow = 0;
    for (let oct = 1; oct <= 2; oct++) {
      const midi = (oct + 1) * 12 + pc;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      const w = oct === 2 ? 1.25 : 0.8;
      bassPow += goertzelPowerWindowed(samples, winStart, maxWin, sampleRate, freq, stride) * w;
    }
    bass[pc] = Math.sqrt(bassPow);

    let harmPow = 0;
    for (let oct = 3; oct <= 5; oct++) {
      const midi = (oct + 1) * 12 + pc;
      const freq = 440 * Math.pow(2, (midi - 69) / 12);
      if (freq < (sampleRate / stride) * 0.44) {
        const w = oct === 3 ? 1.25 : oct === 4 ? 1.1 : 0.65;
        harmPow += goertzelPowerWindowed(samples, winStart, maxWin, sampleRate, freq, stride) * w;
      }
    }
    harmony[pc] = Math.sqrt(harmPow);
  }

  const maxBass = Math.max(...bass, 1e-6);
  const maxHarm = Math.max(...harmony, 1e-6);
  const normBass = bass.map((v) => v / maxBass);
  const normHarm = harmony.map((v) => v / maxHarm);

  const combined = normHarm.map((h, i) => {
    const raw = h * 0.72 + normBass[i] * 0.48;
    return raw;
  });
  const maxComb = Math.max(...combined, 1e-6);
  return {
    bass: normBass,
    harmony: normHarm,
    combined: combined.map((v) => v / maxComb),
    energy,
  };
}

function cosineDistance(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < 12; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na < 1e-8 || nb < 1e-8) return 0;
  return Math.max(0, Math.min(1, 1 - dot / (Math.sqrt(na) * Math.sqrt(nb))));
}

/**
 * Estimates original major tonic key via Krumhansl-Schmuckler correlation.
 */
function estimateOriginalKey(chroma: number[]): CanonicalKey {
  let bestKeyIdx = 0;
  let bestScore = -Infinity;
  for (let root = 0; root < 12; root++) {
    let dot = 0;
    for (let i = 0; i < 12; i++) {
      dot += chroma[(root + i) % 12] * MAJOR_PROFILE[i];
    }
    if (dot > bestScore) {
      bestScore = dot;
      bestKeyIdx = root;
    }
  }
  return ALL_KEYS[bestKeyIdx] ?? 'C';
}

/**
 * Computes a 100Hz (10ms hop) multi-band percussive onset envelope + low-band kick accent envelope.
 * Prefers the isolated `drums` stem when available so vocals/pads never distort beat positions.
 */
function computeOnsetEnvelopes(
  drumSamples: Float32Array,
  fullSamples: Float32Array,
  sampleRate: number
): { onsetEnv: Float32Array; kickEnv: Float32Array; envRate: number } {
  const envRate = 100; // 10ms hop => super tight beat alignment!
  const hop = Math.max(64, Math.floor(sampleRate / envRate));
  const frameCount = Math.max(1, Math.floor(drumSamples.length / hop));

  // Measure whether isolated drum stem has meaningful energy; blend with full mix if quiet (e.g. a cappella/ballad)
  let drumEnergySum = 0;
  let fullEnergySum = 0;
  const checkLen = Math.min(drumSamples.length, Math.floor(sampleRate * 30));
  for (let i = 0; i < checkLen; i += 16) {
    drumEnergySum += drumSamples[i] * drumSamples[i];
    fullEnergySum += fullSamples[i] * fullSamples[i];
  }
  const drumRatio = Math.sqrt(drumEnergySum / (fullEnergySum + 1e-9));
  const drumWeight = drumRatio > 0.14 ? 0.78 : drumRatio > 0.05 ? 0.5 : 0.2;
  const fullWeight = 1 - drumWeight;

  const onsetEnv = new Float32Array(frameCount);
  const kickEnv = new Float32Array(frameCount);

  // Simple 1-pole low-pass (<150Hz) and high-pass (>2.2kHz) filters for kick/snare/hat flux separation
  const lpAlpha = 1 - Math.exp((-2 * Math.PI * 150) / sampleRate);
  const hpAlpha = Math.exp((-2 * Math.PI * 2200) / sampleRate);

  let lpState = 0;
  let hpPrevIn = 0;
  let hpState = 0;
  let prevLow = 0;
  let prevMid = 0;
  let prevHigh = 0;

  for (let f = 0; f < frameCount; f++) {
    const base = f * hop;
    let sumLow = 0;
    let sumMid = 0;
    let sumHigh = 0;

    for (let i = 0; i < hop; i++) {
      const idx = base + i;
      const x = drumSamples[idx] * drumWeight + fullSamples[idx] * fullWeight;
      lpState += lpAlpha * (x - lpState);
      hpState = hpAlpha * (hpState + x - hpPrevIn);
      hpPrevIn = x;
      const mid = x - lpState - hpState;

      sumLow += lpState * lpState;
      sumMid += mid * mid;
      sumHigh += hpState * hpState;
    }

    const low = Math.sqrt(sumLow / hop);
    const mid = Math.sqrt(sumMid / hop);
    const high = Math.sqrt(sumHigh / hop);

    const fluxLow = Math.max(0, low - prevLow * 0.86);
    const fluxMid = Math.max(0, mid - prevMid * 0.88);
    const fluxHigh = Math.max(0, high - prevHigh * 0.9);

    prevLow = low;
    prevMid = mid;
    prevHigh = high;

    // Emphasize kick & snare attack cleanly for gospel pocket tracking
    onsetEnv[f] = fluxLow * 1.45 + fluxMid * 1.0 + fluxHigh * 0.55;
    kickEnv[f] = fluxLow;
  }

  // Smooth slightly with 3-tap kernel & normalize by local max
  const smoothed = new Float32Array(frameCount);
  let maxEnv = 1e-6;
  for (let f = 0; f < frameCount; f++) {
    const a = onsetEnv[Math.max(0, f - 1)];
    const b = onsetEnv[f];
    const c = onsetEnv[Math.min(frameCount - 1, f + 1)];
    const v = a * 0.25 + b * 0.5 + c * 0.25;
    smoothed[f] = v;
    if (v > maxEnv) maxEnv = v;
  }
  for (let f = 0; f < frameCount; f++) {
    smoothed[f] /= maxEnv;
  }

  return { onsetEnv: smoothed, kickEnv, envRate };
}

/**
 * Estimates tempo (BPM) via harmonic-comb autocorrelation (reinforces 1x, 2x, 3x lags),
 * then runs Ellis-style Dynamic Programming Beat Tracking across the ENTIRE song so beats
 * follow live gospel rubato, swells, and subtle tempo drift accurately.
 */
function trackBeatsDP(
  onsetEnv: Float32Array,
  envRate: number,
  durationSec: number
): { bpm: number; beatTimes: number[] } {
  const n = onsetEnv.length;
  // Analyze up to first 120 seconds for rock-solid global tempo lock
  const tempoWindow = Math.min(n, envRate * 120);

  let bestBpm = 68;
  let bestScore = -Infinity;

  for (let bpm = 52; bpm <= 148; bpm++) {
    const lag = Math.round((60 / bpm) * envRate);
    if (lag < 20 || lag >= tempoWindow / 3) continue;

    let comb = 0;
    let totalW = 0;
    const harmonics = [
      { mult: 1, weight: 1.0 },
      { mult: 2, weight: 0.65 },
      { mult: 3, weight: 0.35 },
    ];
    for (const h of harmonics) {
      const hLag = lag * h.mult;
      if (hLag >= tempoWindow - 10) continue;
      let corr = 0;
      const len = tempoWindow - hLag;
      // Step by 2 frames for fast tempo scan
      for (let i = 0; i < len; i += 2) {
        corr += onsetEnv[i] * onsetEnv[i + hLag];
      }
      comb += (corr / (len / 2)) * h.weight;
      totalW += h.weight;
    }

    // Gentle musical prior centered on common gospel worship & praise tempi (62..96 BPM)
    const gaussianPrior = Math.exp(-Math.pow((bpm - 76) / 34, 2));
    const score = (comb / Math.max(1e-6, totalW)) * (0.86 + 0.24 * gaussianPrior);
    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }

  // Ellis-style Forward Dynamic Programming beat tracking across ENTIRE song
  const period = (60 / bestBpm) * envRate; // expected frames per beat
  const minLag = Math.max(12, Math.floor(period * 0.65));
  const maxLag = Math.min(n - 1, Math.ceil(period * 1.42));
  const tempoTightness = 68.0; // penalizes unnatural jitter while allowing genuine rubato!

  const cumScore = new Float32Array(n);
  const backPtr = new Int32Array(n);
  backPtr.fill(-1);

  for (let t = 0; t < n; t++) {
    let bestPrev = -1;
    let bestPrevScore = -Infinity;
    const lo = Math.max(0, t - maxLag);
    const hi = t - minLag;

    for (let p = lo; p <= hi; p++) {
      const ratio = Math.log((t - p) / period);
      const penalty = tempoTightness * ratio * ratio;
      const candidate = cumScore[p] - penalty;
      if (candidate > bestPrevScore) {
        bestPrevScore = candidate;
        bestPrev = p;
      }
    }

    // Scale onset strength against transition penalty so beats land cleanly on real hits
    cumScore[t] = onsetEnv[t] * 1.6 + (bestPrev >= 0 ? bestPrevScore : 0);
    backPtr[t] = bestPrev;
  }

  // Backtrack from best endpoint within the last 1.5 beats
  let endFrame = n - 1;
  let endBest = -Infinity;
  const tailStart = Math.max(0, n - Math.ceil(period * 1.6));
  for (let t = tailStart; t < n; t++) {
    if (cumScore[t] > endBest) {
      endBest = cumScore[t];
      endFrame = t;
    }
  }

  const frames: number[] = [];
  let cur = endFrame;
  while (cur >= 0) {
    frames.push(cur);
    cur = backPtr[cur];
  }
  frames.reverse();

  // Convert to timestamps, and refine initial beat spacing if intro was completely silent
  const beatTimes = frames
    .map((f) => Number((f / envRate).toFixed(3)))
    .filter((t) => t >= 0 && t < durationSec);

  // Fallback guard if audio is ultra-ambient/quiet
  if (beatTimes.length < 4) {
    const secPerBeat = 60 / bestBpm;
    const fallback: number[] = [];
    for (let t = 0; t < durationSec; t += secPerBeat) {
      fallback.push(Number(t.toFixed(3)));
    }
    return { bpm: bestBpm, beatTimes: fallback };
  }

  // Refine displayed BPM from median inter-beat interval (more accurate than integer grid)
  const intervals: number[] = [];
  for (let i = 1; i < beatTimes.length; i++) {
    const d = beatTimes[i] - beatTimes[i - 1];
    if (d > 0.3 && d < 1.5) intervals.push(d);
  }
  if (intervals.length > 4) {
    intervals.sort((a, b) => a - b);
    const medianInterval = intervals[intervals.length >> 1];
    const refined = Math.round(60 / medianInterval);
    if (refined >= 50 && refined <= 155) bestBpm = refined;
  }

  return { bpm: bestBpm, beatTimes };
}

/**
 * Computes emission log-scores for all 96 chord states (12 roots x 8 qualities) for one beat.
 */
function scoreBeatChords(
  chroma: number[],
  bassChroma: number[],
  originalKeyIdx: number
): Float32Array {
  const scores = new Float32Array(NUM_STATES);
  const tCount = CHORD_TEMPLATES.length;

  for (let rootPc = 0; rootPc < 12; rootPc++) {
    const rel = (rootPc - originalKeyIdx + 12) % 12;
    // Gospel harmonic prior favoring diatonic degrees (I, ii, iii, IV, V, vi) while allowing chromatic passing chords
    const diatonicBonus =
      rel === 0 || rel === 5 || rel === 7 || rel === 9
        ? 0.14
        : rel === 2 || rel === 4
          ? 0.07
          : rel === 10
            ? 0.02 // bVII gospel borrow!
            : -0.04;

    const bassBonus = bassChroma[rootPc] * 0.18;

    for (let q = 0; q < tCount; q++) {
      const tpl = CHORD_TEMPLATES[q];
      let match = 0;
      let penalty = 0;
      for (let i = 0; i < 12; i++) {
        const w = tpl.weights[i];
        const c = chroma[(rootPc + i) % 12];
        if (w > 0) match += w * c;
        else penalty += c * 0.2;
      }
      // Slight parsimony preference for clean triads unless extensions are strongly present
      const simplicityBonus = q <= 1 ? 0.035 : q === 7 ? -0.05 : 0;
      scores[rootPc * tCount + q] = match / tpl.norm - penalty + diatonicBonus + bassBonus + simplicityBonus;
    }
  }
  return scores;
}

/**
 * Detects the true musical downbeat phase (0, 1, 2, or 3) using:
 * 1) Harmonic chord-change flux (gospel chords change overwhelmingly on Beat 1 & Beat 3!)
 * 2) Low-band kick drum accent energy
 */
function detectDownbeatPhase(
  beatTimes: number[],
  kickEnv: Float32Array,
  envRate: number,
  hcf: Float32Array
): number {
  const phaseScores = [0, 0, 0, 0];
  const count = Math.min(beatTimes.length, hcf.length);

  for (let b = 0; b < count; b++) {
    const phase = b % 4;
    const frame = Math.min(kickEnv.length - 1, Math.max(0, Math.round(beatTimes[b] * envRate)));
    let kick = kickEnv[frame];
    if (frame > 0) kick = Math.max(kick, kickEnv[frame - 1]);
    if (frame + 1 < kickEnv.length) kick = Math.max(kick, kickEnv[frame + 1]);

    // Strongest cue: harmonic change lands on beat 1 (and secondary on beat 3)
    phaseScores[phase] += hcf[b] * 2.2 + kick * 1.1;
    phaseScores[(phase + 2) % 4] += hcf[b] * 0.65;
  }

  let bestPhase = 0;
  for (let p = 1; p < 4; p++) {
    if (phaseScores[p] > phaseScores[bestPhase]) bestPhase = p;
  }
  return bestPhase;
}

/**
 * Stem-guided DP Beat Tracker + Downbeat & Viterbi On-Beat Chord Aligner (v2).
 *
 * Uses `stems.drums` (when provided) for razor-sharp beat/downbeat detection, and
 * `stems.instruments` (when provided) for vocal-free, drum-free chord recognition across
 * EVERY beat of the entire song!
 */
export async function analyzeUploadedAudioFile(
  input: AnalyzeAudioInput | File,
  legacyTitle?: string
): Promise<AnalyzedSongResult | null> {
  if (typeof window === 'undefined') return null;

  const isLegacyFile = input instanceof File;
  const file = isLegacyFile ? input : input.file;
  const title = isLegacyFile ? legacyTitle ?? 'Uploaded Song' : input.title;
  const preDecoded = isLegacyFile ? undefined : input.decodedBuffer;
  const stems = isLegacyFile ? undefined : input.stems;

  let tempCtx: AudioContext | null = null;
  try {
    let audioBuffer = preDecoded;
    if (!audioBuffer && file) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      const arrayBuffer = await file.arrayBuffer();
      tempCtx = new AudioCtx();
      audioBuffer = await tempCtx.decodeAudioData(arrayBuffer);
    }
    if (!audioBuffer) return null;

    const sampleRate = audioBuffer.sampleRate;
    const durationSec = Math.round(audioBuffer.duration);

    const fullMono = mixToMono(audioBuffer);
    const drumMono = stems ? mixToMono(stems.drums) : fullMono;
    const harmonicMono = stems ? mixToMono(stems.instruments) : fullMono;

    // Check harmonic stem energy (if song is purely vocals or stem was quiet, blend full mix safely)
    let harmE = 0;
    let fullE = 0;
    const checkN = Math.min(harmonicMono.length, Math.floor(sampleRate * 25));
    for (let i = 0; i < checkN; i += 16) {
      harmE += harmonicMono[i] * harmonicMono[i];
      fullE += fullMono[i] * fullMono[i];
    }
    const harmSrc = harmE > fullE * 0.04 ? harmonicMono : fullMono;

    // 1. Multi-band 100Hz onset envelopes + DP beat tracking across the ENTIRE song
    const { onsetEnv, kickEnv, envRate } = computeOnsetEnvelopes(drumMono, fullMono, sampleRate);
    const { bpm, beatTimes: rawBeatTimes } = trackBeatsDP(onsetEnv, envRate, audioBuffer.duration);

    // 2. Per-beat dual-register chromagram directly on the isolated harmonic stem!
    const beatChromas: Array<{ bass: number[]; harmony: number[]; combined: number[]; energy: number }> = [];
    const globalChroma = new Array<number>(12).fill(0);

    for (let b = 0; b < rawBeatTimes.length; b++) {
      const startT = rawBeatTimes[b];
      const endT =
        b + 1 < rawBeatTimes.length
          ? rawBeatTimes[b + 1]
          : Math.min(audioBuffer.duration, startT + 60 / bpm);
      const c = computeDualChroma(harmSrc, sampleRate, startT, endT);
      beatChromas.push(c);

      // Weight global key estimation by harmonic loudness (ignores silent intros/outros)
      const w = c.energy;
      for (let pc = 0; pc < 12; pc++) {
        globalChroma[pc] += (c.harmony[pc] * 0.7 + c.bass[pc] * 0.3) * w;
      }

      if (b > 0 && b % 40 === 0) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    const originalKey = estimateOriginalKey(globalChroma);
    const origKeyIdx = ALL_KEYS.indexOf(originalKey);

    // 3. Harmonic Change Function (HCF) between consecutive beats
    const hcf = new Float32Array(beatChromas.length);
    for (let b = 1; b < beatChromas.length; b++) {
      const harmDist = cosineDistance(beatChromas[b].combined, beatChromas[b - 1].combined);
      const bassDist = cosineDistance(beatChromas[b].bass, beatChromas[b - 1].bass);
      hcf[b] = Math.min(1, harmDist * 0.75 + bassDist * 0.35);
    }

    // 4. Detect true downbeat phase (0..3) and align beatTimes to Beat 1!
    const downbeatPhase = detectDownbeatPhase(rawBeatTimes, kickEnv, envRate, hcf);
    const alignedStart = downbeatPhase < rawBeatTimes.length - 4 ? downbeatPhase : 0;
    const beatTimes = rawBeatTimes.slice(alignedStart);
    const alignedChromas = beatChromas.slice(alignedStart);
    const alignedHcf = hcf.slice(alignedStart);

    // 5. Viterbi sequence decoding over EVERY beat of the ENTIRE song!
    const numBeats = alignedChromas.length;
    const tCount = CHORD_TEMPLATES.length;
    const emissions: Float32Array[] = alignedChromas.map((c) =>
      scoreBeatChords(c.combined, c.bass, origKeyIdx)
    );

    const dp = new Float32Array(NUM_STATES);
    const nextDp = new Float32Array(NUM_STATES);
    const back = Array.from({ length: numBeats }, () => new Int16Array(NUM_STATES));

    // Initialize beat 0
    for (let s = 0; s < NUM_STATES; s++) {
      dp[s] = emissions[0][s];
    }

    // Decode optimal beat-aligned chord sequence
    for (let b = 1; b < numBeats; b++) {
      const beatInBar = b % 4; // 0 = Beat 1, 2 = Beat 3
      const harmonicJump = alignedHcf[b];

      // Find global best previous state quickly (O(K) instead of O(K^2)!)
      let bestPrevState = 0;
      let bestPrevVal = dp[0];
      for (let s = 1; s < NUM_STATES; s++) {
        if (dp[s] > bestPrevVal) {
          bestPrevVal = dp[s];
          bestPrevState = s;
        }
      }

      // Dynamic switch penalty:
      // - Low when harmony genuinely shifts (so chords change on the EXACT beat played!)
      // - Higher inside a bar (beats 2 & 4) when harmony barely moved (stops spurious jitter!)
      const metricBias = beatInBar === 0 ? 0.0 : beatInBar === 2 ? 0.1 : 0.24;
      const stayBonus = Math.max(0.02, 0.36 + metricBias - harmonicJump * 0.72);

      const em = emissions[b];
      const backRow = back[b];
      for (let s = 0; s < NUM_STATES; s++) {
        const stayScore = dp[s] + stayBonus;
        const switchScore = bestPrevVal;
        if (stayScore >= switchScore) {
          nextDp[s] = stayScore + em[s];
          backRow[s] = s;
        } else {
          nextDp[s] = switchScore + em[s];
          backRow[s] = bestPrevState;
        }
      }
      dp.set(nextDp);
    }

    // Backtrack optimal chord sequence across the entire song
    const statePath = new Int16Array(numBeats);
    let bestEnd = 0;
    for (let s = 1; s < NUM_STATES; s++) {
      if (dp[s] > dp[bestEnd]) bestEnd = s;
    }
    statePath[numBeats - 1] = bestEnd;
    for (let b = numBeats - 1; b > 0; b--) {
      statePath[b - 1] = back[b][statePath[b]];
    }

    // 6. Group contiguous beats of the same chord into exact beat-aligned ChordEvents
    const sectionNames = ['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Bridge', 'Chorus 2', 'Outro'];
    const chords: ChordEvent[] = [];

    let bStart = 0;
    while (bStart < numBeats) {
      const state = statePath[bStart];
      let bEnd = bStart + 1;
      while (bEnd < numBeats && statePath[bEnd] === state) {
        bEnd++;
      }

      const rootPc = Math.floor(state / tCount);
      const qIdx = state % tCount;
      const quality = CHORD_TEMPLATES[qIdx].quality;
      const rootOffset = (rootPc - origKeyIdx + 12) % 12;

      const startTime = beatTimes[bStart];
      const beats = Math.max(1, bEnd - bStart);

      // Compute confidence from average emission margin against 2nd-best chord root
      let marginSum = 0;
      const avgBass = new Array<number>(12).fill(0);
      for (let k = bStart; k < bEnd; k++) {
        const em = emissions[k];
        const chosen = em[state];
        let runnerUp = -Infinity;
        for (let s = 0; s < NUM_STATES; s++) {
          if (Math.floor(s / tCount) !== rootPc && em[s] > runnerUp) {
            runnerUp = em[s];
          }
        }
        marginSum += Math.max(0, chosen - runnerUp);
        for (let pc = 0; pc < 12; pc++) avgBass[pc] += alignedChromas[k].bass[pc];
      }
      const avgMargin = marginSum / beats;
      const confidence = Math.max(0.55, Math.min(0.98, Number((0.6 + avgMargin * 1.1).toFixed(2))));

      // Detect strong bass inversion / slash chord (e.g. F#/A#, C#/F) when bass strongly differs from root
      let bestBassPc = rootPc;
      for (let pc = 0; pc < 12; pc++) {
        if (avgBass[pc] > avgBass[bestBassPc]) bestBassPc = pc;
      }
      let bassSemitoneOffset: number | undefined;
      if (bestBassPc !== rootPc && avgBass[bestBassPc] > avgBass[rootPc] * 1.42) {
        // Only tag musically common gospel slash bass notes (3rd, 5th, 7th, 2nd, 4th)
        const interval = (bestBassPc - rootPc + 12) % 12;
        if (interval === 3 || interval === 4 || interval === 7 || interval === 10 || interval === 11) {
          bassSemitoneOffset = (bestBassPc - origKeyIdx + 12) % 12;
        }
      }

      const secIdx = Math.min(
        sectionNames.length - 1,
        Math.floor((startTime / Math.max(1, audioBuffer.duration)) * sectionNames.length)
      );

      // Keep bar-level beat splits clean (don't display 16-beat single sustained block in timeline)
      let cursor = bStart;
      let remaining = beats;
      while (remaining > 0) {
        const chunkBeats = remaining > 8 ? 4 : remaining;
        const cStart = beatTimes[cursor];
        const cEndIdx = cursor + chunkBeats;
        const cEnd =
          cEndIdx < beatTimes.length
            ? beatTimes[cEndIdx]
            : Math.min(audioBuffer.duration, cStart + (chunkBeats * 60) / bpm);

        chords.push({
          id: `dsp-${Date.now()}-${chords.length}`,
          degree: semitoneOffsetToDegree(rootOffset),
          quality,
          rootSemitoneOffset: rootOffset,
          bassSemitoneOffset,
          startTime: Number(cStart.toFixed(2)),
          duration: Number(Math.max(0.25, cEnd - cStart).toFixed(2)),
          beats: chunkBeats,
          section: sectionNames[secIdx],
          confidence,
          lyricCue: `${sectionNames[secIdx]} · on-beat`,
        });

        cursor += chunkBeats;
        remaining -= chunkBeats;
      }

      bStart = bEnd;
    }

    // Build sections cleanly
    const sections: SongSection[] = [];
    for (const ch of chords) {
      const prev = sections[sections.length - 1];
      if (!prev || prev.name !== ch.section) {
        sections.push({
          id: `sec-${ch.section.toLowerCase().replace(/\s+/g, '-')}-${sections.length}`,
          name: ch.section,
          startTime: ch.startTime,
          endTime: Number((ch.startTime + ch.duration).toFixed(2)),
        });
      } else {
        prev.endTime = Number((ch.startTime + ch.duration).toFixed(2));
      }
    }

    const lyrics: LyricLine[] = sections.map((sec, idx) => ({
      id: `dsp-lyr-${idx}`,
      startTime: sec.startTime,
      endTime: sec.endTime,
      section: sec.name,
      text: `${title} — ${sec.name} (play along in target key)`,
    }));

    return {
      durationSec,
      bpm,
      originalKey,
      beatTimes,
      chords,
      lyrics,
      sections,
      isLocalDspAnalysis: true,
    };
  } catch {
    return null;
  } finally {
    if (tempCtx) {
      tempCtx.close().catch(() => {});
    }
  }
}
