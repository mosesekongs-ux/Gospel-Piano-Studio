import {
  CanonicalKey,
  ChordComplexity,
  ChordEvent,
  ChordQuality,
  PlayingStyle,
  VoicingResult,
} from '@/src/types/studio';

export const ALL_KEYS: CanonicalKey[] = [
  'C',
  'C#',
  'D',
  'Eb',
  'E',
  'F',
  'F#',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
];

const KEY_TO_SEMITONE: Record<CanonicalKey, number> = {
  C: 0,
  'C#': 1,
  D: 2,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  G: 7,
  Ab: 8,
  A: 9,
  Bb: 10,
  B: 11,
};

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const FLAT_KEYS = new Set<CanonicalKey>(['F', 'Bb', 'Eb', 'Ab']);

export function getNoteNamesForKey(key: CanonicalKey): string[] {
  return FLAT_KEYS.has(key) ? FLAT_NAMES : SHARP_NAMES;
}

export function keyToSemitone(key: CanonicalKey): number {
  return KEY_TO_SEMITONE[key] ?? 0;
}

/**
 * Returns the shortest vocal-friendly pitch shift in semitones (-6..+6)
 * from originalKey to targetKey. E.g. Bb (10) -> F# (6) = -4 semitones.
 */
export function getShortestSemitoneShift(
  originalKey: CanonicalKey,
  targetKey: CanonicalKey
): number {
  let delta = keyToSemitone(targetKey) - keyToSemitone(originalKey);
  while (delta > 6) delta -= 12;
  while (delta < -6) delta += 12;
  return delta;
}

export function formatSemitoneShift(delta: number): string {
  if (delta === 0) return 'Original pitch';
  return `${delta > 0 ? '+' : ''}${delta} st`;
}

export function midiToNoteName(midi: number, key: CanonicalKey = 'F#'): string {
  const names = getNoteNamesForKey(key);
  const pc = ((midi % 12) + 12) % 12;
  return names[pc];
}

export function midiToNoteWithOctave(midi: number, key: CanonicalKey = 'F#'): string {
  const octave = Math.floor(midi / 12) - 1;
  return `${midiToNoteName(midi, key)}${octave}`;
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function isBlackKey(midi: number): boolean {
  const pc = ((midi % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

export const CHORD_QUALITIES: { value: ChordQuality; label: string; suffix: string }[] = [
  { value: 'maj', label: 'Major', suffix: '' },
  { value: 'min', label: 'Minor', suffix: 'm' },
  { value: '7', label: 'Dominant 7', suffix: '7' },
  { value: 'maj7', label: 'Major 7', suffix: 'maj7' },
  { value: 'min7', label: 'Minor 7', suffix: 'm7' },
  { value: 'sus4', label: 'Sus4', suffix: 'sus4' },
  { value: 'sus2', label: 'Sus2', suffix: 'sus2' },
  { value: 'add9', label: 'Add9', suffix: 'add9' },
  { value: '6', label: 'Major 6', suffix: '6' },
  { value: 'min6', label: 'Minor 6', suffix: 'm6' },
  { value: 'dim', label: 'Diminished', suffix: 'dim' },
  { value: 'dim7', label: 'Dim 7', suffix: 'dim7' },
  { value: 'aug', label: 'Augmented', suffix: 'aug' },
];

export function getQualitySuffix(quality: ChordQuality): string {
  return CHORD_QUALITIES.find((q) => q.value === quality)?.suffix ?? '';
}

export function getQualityLabel(quality: ChordQuality): string {
  return CHORD_QUALITIES.find((q) => q.value === quality)?.label ?? 'Major';
}

const MAJOR_DEGREE_SEMITONES: Record<number, number> = {
  0: 1,
  1: 1,
  2: 2,
  3: 2,
  4: 3,
  5: 4,
  6: 4,
  7: 5,
  8: 6,
  9: 6,
  10: 7,
  11: 7,
};

export function semitoneOffsetToDegree(offset: number): number {
  const norm = ((offset % 12) + 12) % 12;
  return MAJOR_DEGREE_SEMITONES[norm] ?? 1;
}

const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const ROMAN_LOWER = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];

export function getRomanNumeral(degree: number, quality: ChordQuality): string {
  const idx = Math.max(0, Math.min(6, degree - 1));
  const isMinorOrDim =
    quality === 'min' ||
    quality === 'min7' ||
    quality === 'min6' ||
    quality === 'dim' ||
    quality === 'dim7';
  const base = isMinorOrDim ? ROMAN_LOWER[idx] : ROMAN_UPPER[idx];
  if (quality === 'dim' || quality === 'dim7') return `${base}°`;
  if (quality === 'aug') return `${base}+`;
  return base;
}

/** Intervals above root for each chord quality */
const BASE_INTERVALS: Record<ChordQuality, number[]> = {
  maj: [0, 4, 7],
  min: [0, 3, 7],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  min7: [0, 3, 7, 10],
  sus4: [0, 5, 7],
  sus2: [0, 2, 7],
  add9: [0, 4, 7, 14],
  '6': [0, 4, 7, 9],
  min6: [0, 3, 7, 9],
  dim: [0, 3, 6],
  dim7: [0, 3, 6, 9],
  aug: [0, 4, 8],
};

/** Applies gospel chord complexity coloring without altering harmonic function */
function resolveComplexityQuality(
  quality: ChordQuality,
  complexity: ChordComplexity
): { effectiveQuality: ChordQuality; extraRhIntervals: number[] } {
  if (complexity === 'simple') {
    if (quality === 'maj7' || quality === 'add9' || quality === '6') {
      return { effectiveQuality: 'maj', extraRhIntervals: [] };
    }
    if (quality === 'min7' || quality === 'min6') {
      return { effectiveQuality: 'min', extraRhIntervals: [] };
    }
    return { effectiveQuality: quality, extraRhIntervals: [] };
  }

  if (complexity === 'best') {
    // Rich gospel extensions (add9, maj9, m9, 13th feel)
    if (quality === 'maj' || quality === 'maj7') {
      return { effectiveQuality: quality === 'maj' ? 'maj7' : quality, extraRhIntervals: [14] };
    }
    if (quality === 'min' || quality === 'min7') {
      return { effectiveQuality: 'min7', extraRhIntervals: [14] };
    }
    if (quality === '7') {
      return { effectiveQuality: '7', extraRhIntervals: [14, 21] };
    }
    if (quality === 'sus4') {
      return { effectiveQuality: 'sus4', extraRhIntervals: [10, 14] };
    }
  }

  return { effectiveQuality: quality, extraRhIntervals: [] };
}

/**
 * Computes exact Left Hand (blue) and Right Hand (orange) MIDI notes
 * centered cleanly inside the piano viewport (C3=48 .. E6=88).
 */
export function computeChordVoicing(
  chord: ChordEvent,
  targetKey: CanonicalKey,
  complexity: ChordComplexity,
  style: PlayingStyle
): VoicingResult {
  const keySemitone = keyToSemitone(targetKey);
  const rootPc = (keySemitone + chord.rootSemitoneOffset) % 12;
  const bassPc =
    chord.bassSemitoneOffset !== undefined
      ? (keySemitone + chord.bassSemitoneOffset) % 12
      : undefined;

  const noteNames = getNoteNamesForKey(targetKey);
  const rootName = noteNames[rootPc];
  const bassName = bassPc !== undefined ? noteNames[bassPc] : undefined;

  const { effectiveQuality, extraRhIntervals } = resolveComplexityQuality(
    chord.quality,
    complexity
  );

  // Place Left Hand root comfortably in lower octave (C3..B3 = 48..59)
  const lhBassPc = bassPc !== undefined ? bassPc : rootPc;
  let lhRoot = 48 + lhBassPc;
  if (lhRoot > 56) lhRoot -= 12; // keep low gospel bass centered (e.g. F#2..F3 -> or lift up into C3..E4)
  if (lhRoot < 48) lhRoot += 12;

  const intervals = BASE_INTERVALS[effectiveQuality] ?? [0, 4, 7];

  let leftHandMidi: number[];
  if (style === 'stripped' || style === 'call_response') {
    // Clean, beginner-friendly root + fifth shell in left hand (matches F# + C# spec!)
    leftHandMidi = [lhRoot, lhRoot + 7];
  } else if (style === 'flowing' || style === 'worship_swell') {
    // Warm open gospel shell: root + fifth + octave root
    leftHandMidi = [lhRoot, lhRoot + 7, lhRoot + 12];
  } else if (style === 'quartal_neo') {
    // Modern neo-soul root + fifth + flat7/major7 drop shell
    const seventh =
      effectiveQuality === 'maj' || effectiveQuality === 'maj7' ? 11 : 10;
    leftHandMidi = [lhRoot, lhRoot + 7, lhRoot + seventh].filter((n) => n <= 67);
  } else if (style === 'gospel_bounce' || style === 'sunday_shout') {
    // Punchy gospel octave bass
    leftHandMidi = [lhRoot, lhRoot + 12];
  } else {
    // Full pianist: root + fifth + 10th/7th color
    const thirdOrColor =
      effectiveQuality === 'min' || effectiveQuality === 'min7' || effectiveQuality === 'min6'
        ? 15
        : effectiveQuality === 'sus4'
          ? 12
          : 16;
    const raw = [lhRoot, lhRoot + 7, lhRoot + thirdOrColor];
    leftHandMidi = raw.filter((n) => n <= 67);
  }

  // Right Hand voicing placed cleanly above left hand around C4..F5 (60..77)
  let rhRoot = 60 + rootPc;
  if (rhRoot > 69) rhRoot -= 12;

  let rhRaw: number[];
  if (style === 'quartal_neo') {
    // Stacked 4ths neo-soul gospel color above the 3rd/7th
    const guideThird =
      effectiveQuality === 'min' || effectiveQuality === 'min7' ? 3 : 4;
    rhRaw = [rhRoot + guideThird, rhRoot + guideThird + 5, rhRoot + guideThird + 10, rhRoot + guideThird + 15];
  } else if (style === 'sunday_shout') {
    // Bright open triad doubled on top octave for energetic praise cut
    const third =
      effectiveQuality === 'min' || effectiveQuality === 'min7' ? 3 : 4;
    rhRaw = [rhRoot, rhRoot + third, rhRoot + 7, rhRoot + 12];
  } else if (style === 'worship_swell') {
    // Wide lush add9 / fifth shimmer voicing
    const third =
      effectiveQuality === 'min' || effectiveQuality === 'min7' ? 3 : 4;
    rhRaw = [rhRoot + third, rhRoot + 7, rhRoot + 12, rhRoot + 14];
  } else if (style === 'stripped' && effectiveQuality === 'maj' && intervals.length === 3) {
    // Clear first-inversion triad: 3rd, 5th, root (e.g. F# major => A#, C#, F#)
    rhRaw = [rhRoot + 4, rhRoot + 7, rhRoot + 12];
  } else if (style === 'stripped' && effectiveQuality === 'min' && intervals.length === 3) {
    // Smooth gospel minor voicing: 3rd, 5th, root
    rhRaw = [rhRoot + 3, rhRoot + 7, rhRoot + 12];
  } else {
    rhRaw = [...intervals.map((i) => rhRoot + i), ...extraRhIntervals.map((i) => rhRoot + i)];
  }

  // Keep right-hand strictly inside comfortable visual keyboard (MIDI 64..86) and distinct from LH
  const lhMax = Math.max(...leftHandMidi);
  let rightHandMidi = rhRaw.map((n) => {
    let val = n;
    while (val <= lhMax - 1 && val + 12 <= 86) val += 12;
    while (val > 86) val -= 12;
    return val;
  });

  // Deduplicate and sort ascending
  rightHandMidi = Array.from(new Set(rightHandMidi)).sort((a, b) => a - b);
  leftHandMidi = Array.from(new Set(leftHandMidi)).sort((a, b) => a - b);

  // If complexity is simple/intermediate, limit RH density for clarity
  if (complexity === 'simple' && rightHandMidi.length > 3) {
    rightHandMidi = rightHandMidi.slice(0, 3);
  } else if (rightHandMidi.length > 4) {
    rightHandMidi = rightHandMidi.slice(0, 4);
  }

  const suffix = getQualitySuffix(chord.quality);
  const chordSymbol = bassName ? `${rootName}${suffix}/${bassName}` : `${rootName}${suffix}`;
  const qualityLabel = getQualityLabel(chord.quality);
  const romanNumeral = getRomanNumeral(chord.degree, chord.quality);

  return {
    leftHandMidi,
    rightHandMidi,
    chordSymbol,
    rootName,
    bassName,
    qualityLabel,
    romanNumeral,
    numberLabel: `${chord.degree}`,
    leftHandNotes: leftHandMidi.map((m) => midiToNoteName(m, targetKey)),
    rightHandNotes: rightHandMidi.map((m) => midiToNoteName(m, targetKey)),
  };
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

export function formatTimeShort(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Finds the active chord index at a given playback timestamp.
 */
export function findActiveChordIndex(chords: ChordEvent[], currentTime: number): number {
  if (!chords.length) return -1;
  for (let i = chords.length - 1; i >= 0; i--) {
    if (currentTime >= chords[i].startTime - 0.02) {
      return i;
    }
  }
  return 0;
}

/**
 * Generates an evenly spaced beat grid fallback from BPM and duration.
 */
export function generateBeatGrid(durationSec: number, bpm: number, offsetSec = 0): number[] {
  const secPerBeat = 60 / Math.max(35, bpm);
  const beats: number[] = [];
  for (let t = offsetSec; t <= durationSec; t += secPerBeat) {
    beats.push(Number(t.toFixed(3)));
  }
  return beats;
}

/**
 * Finds the active detected beat index at a given playback timestamp.
 */
export function findActiveBeatIndex(beatTimes: number[], currentTime: number): number {
  if (!beatTimes.length) return 0;
  let lo = 0;
  let hi = beatTimes.length - 1;
  let ans = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (beatTimes[mid] <= currentTime + 0.025) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}

/**
 * Finds how many whole beats remain until the next chord change,
 * using actual detected beat timestamps when available.
 */
export function getBeatsUntilNextChord(
  chord: ChordEvent | undefined,
  currentTime: number,
  bpm: number,
  beatTimes?: number[]
): number {
  if (!chord || bpm <= 0) return 0;
  const chordEnd = chord.startTime + chord.duration;
  if (beatTimes && beatTimes.length > 0) {
    const upcoming = beatTimes.filter(
      (t) => t > currentTime + 0.05 && t <= chordEnd + 0.08
    ).length;
    if (upcoming > 0) return upcoming;
  }
  const elapsedInChord = Math.max(0, currentTime - chord.startTime);
  const remainingSec = Math.max(0, chord.duration - elapsedInChord);
  const secPerBeat = 60 / bpm;
  const beatsLeft = Math.ceil(remainingSec / secPerBeat);
  return Math.max(1, beatsLeft);
}

/** Piano display range: C3 (48) through E6 (88) => 24 white keys */
export const KEYBOARD_START_MIDI = 48; // C3
export const KEYBOARD_END_MIDI = 88; // E6

/** Computer keyboard to MIDI mapping for live interactive practice (home row = white keys) */
export const COMPUTER_KEY_TO_MIDI: Record<string, number> = {
  a: 60, // C4
  w: 61, // C#4
  s: 62, // D4
  e: 63, // D#4
  d: 64, // E4
  f: 65, // F4
  t: 66, // F#4
  g: 67, // G4
  y: 68, // G#4
  h: 69, // A4
  u: 70, // A#4
  j: 71, // B4
  k: 72, // C5
  o: 73, // C#5
  l: 74, // D5
  p: 75, // D#5
  ';': 76, // E5
  z: 48, // C3
  x: 50, // D3
  c: 52, // E3
  v: 53, // F3
  b: 55, // G3
  n: 57, // A3
  m: 59, // B3
};
