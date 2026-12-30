import { ChordEvent, LyricLine, PracticeSession, SongItem, SongSection } from '@/src/types/studio';
import { generateBeatGrid } from '@/src/utils/musicTheory';

/**
 * Helper to construct realistic beat-first chord events using real song BPM
 * while allowing variable beat counts per chord change (no artificial fixed grid).
 */
function buildTimedChords(
  bpm: number,
  raw: Array<{
    degree: number;
    quality: ChordEvent['quality'];
    rootSemitoneOffset: number;
    bassSemitoneOffset?: number;
    beats: number;
    section: string;
    confidence: number;
    lyricCue?: string;
  }>,
  prefix: string
): { chords: ChordEvent[]; totalSec: number } {
  const secPerBeat = 60 / bpm;
  let cursor = 0;
  const chords: ChordEvent[] = raw.map((item, idx) => {
    const duration = Number((item.beats * secPerBeat).toFixed(2));
    const event: ChordEvent = {
      id: `${prefix}-ch-${idx}`,
      degree: item.degree,
      quality: item.quality,
      rootSemitoneOffset: item.rootSemitoneOffset,
      bassSemitoneOffset: item.bassSemitoneOffset,
      startTime: Number(cursor.toFixed(2)),
      duration,
      beats: item.beats,
      section: item.section,
      confidence: item.confidence,
      lyricCue: item.lyricCue,
    };
    cursor += duration;
    return event;
  });
  return { chords, totalSec: Math.round(cursor) };
}

// I Give Myself Away — William McDowell (63 BPM, ~4:18 / 258s)
// Real harmonic movement: 1 (maj) -> 5 (maj) -> 6 (min) -> 4 (maj)
// plus subtle passing/suspension gospel variations in Verse, Pre-Chorus & Bridge
const igmRaw: Array<{
  degree: number;
  quality: ChordEvent['quality'];
  rootSemitoneOffset: number;
  bassSemitoneOffset?: number;
  beats: number;
  section: string;
  confidence: number;
  lyricCue?: string;
}> = [
  // Intro (8 bars, 32 beats)
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Intro', confidence: 0.96, lyricCue: '(Soft piano intro)' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Intro', confidence: 0.94, lyricCue: '(Warm pad enters)' },
  { degree: 6, quality: 'min', rootSemitoneOffset: 9, beats: 4, section: 'Intro', confidence: 0.93, lyricCue: '(Hold softly)' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Intro', confidence: 0.95, lyricCue: '(Resolve warm)' },
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Intro', confidence: 0.68, lyricCue: '(Sustained swell)' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Intro', confidence: 0.91, lyricCue: '(Build gently)' },
  { degree: 6, quality: 'min', rootSemitoneOffset: 9, beats: 4, section: 'Intro', confidence: 0.89, lyricCue: '(Breathing room)' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Intro', confidence: 0.92, lyricCue: '(Lead cue)' },

  // Chorus 1 (starting right around 0:30, matching 00:32 screenshot!)
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Chorus', confidence: 0.98, lyricCue: 'I give myself away' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Chorus', confidence: 0.97, lyricCue: 'I give myself away' },
  { degree: 6, quality: 'min', rootSemitoneOffset: 9, beats: 4, section: 'Chorus', confidence: 0.96, lyricCue: 'So You can use me' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Chorus', confidence: 0.95, lyricCue: 'So You can use me' },
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Chorus', confidence: 0.66, lyricCue: 'I give myself away' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Chorus', confidence: 0.94, lyricCue: 'I give myself away' },
  { degree: 6, quality: 'min', rootSemitoneOffset: 9, beats: 4, section: 'Chorus', confidence: 0.95, lyricCue: 'So You can use me' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Chorus', confidence: 0.96, lyricCue: 'So You can use me' },

  // Verse 1
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Verse 1', confidence: 0.95, lyricCue: 'Here I am' },
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, bassSemitoneOffset: 4, beats: 4, section: 'Verse 1', confidence: 0.67, lyricCue: 'Here I stand' },
  { degree: 6, quality: 'min7', rootSemitoneOffset: 9, beats: 4, section: 'Verse 1', confidence: 0.91, lyricCue: 'Lord, my life is in' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Verse 1', confidence: 0.94, lyricCue: 'Your hands' },
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Verse 1', confidence: 0.95, lyricCue: 'Lord, I am longing' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Verse 1', confidence: 0.92, lyricCue: 'To see' },
  { degree: 6, quality: 'min', rootSemitoneOffset: 9, beats: 4, section: 'Verse 1', confidence: 0.93, lyricCue: 'Your desires revealed' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Verse 1', confidence: 0.94, lyricCue: 'In me' },

  // Chorus 2
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Chorus 2', confidence: 0.97, lyricCue: 'I give myself away' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Chorus 2', confidence: 0.96, lyricCue: 'I give myself away' },
  { degree: 6, quality: 'min', rootSemitoneOffset: 9, beats: 4, section: 'Chorus 2', confidence: 0.95, lyricCue: 'So You can use me' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Chorus 2', confidence: 0.95, lyricCue: 'So You can use me' },
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Chorus 2', confidence: 0.96, lyricCue: 'I give myself away' },
  { degree: 5, quality: 'sus4', rootSemitoneOffset: 7, beats: 2, section: 'Chorus 2', confidence: 0.69, lyricCue: 'I give myself' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 2, section: 'Chorus 2', confidence: 0.93, lyricCue: 'away' },
  { degree: 6, quality: 'min', rootSemitoneOffset: 9, beats: 4, section: 'Chorus 2', confidence: 0.94, lyricCue: 'So You can use me' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Chorus 2', confidence: 0.96, lyricCue: 'Use me' },

  // Bridge
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Bridge', confidence: 0.95, lyricCue: 'My life is not my own' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Bridge', confidence: 0.94, lyricCue: 'To You I belong' },
  { degree: 6, quality: 'min', rootSemitoneOffset: 9, beats: 4, section: 'Bridge', confidence: 0.93, lyricCue: 'I give myself' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Bridge', confidence: 0.96, lyricCue: 'I give myself to You' },
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Bridge', confidence: 0.96, lyricCue: 'My life is not my own' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Bridge', confidence: 0.95, lyricCue: 'To You I belong' },
  { degree: 6, quality: 'min', rootSemitoneOffset: 9, beats: 4, section: 'Bridge', confidence: 0.94, lyricCue: 'I give myself' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Bridge', confidence: 0.96, lyricCue: 'I give myself to You' },

  // Verse 2
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Verse 2', confidence: 0.94, lyricCue: 'Take my heart, take my life' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Verse 2', confidence: 0.93, lyricCue: 'As a living sacrifice' },
  { degree: 6, quality: 'min', rootSemitoneOffset: 9, beats: 4, section: 'Verse 2', confidence: 0.91, lyricCue: 'All my dreams, all my plans' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Verse 2', confidence: 0.95, lyricCue: 'Lord, I place them in Your hands' },

  // Final Chorus
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Final Chorus', confidence: 0.97, lyricCue: 'I give myself away' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Final Chorus', confidence: 0.96, lyricCue: 'I give myself away' },
  { degree: 6, quality: 'min', rootSemitoneOffset: 9, beats: 4, section: 'Final Chorus', confidence: 0.95, lyricCue: 'So You can use me' },
  { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Final Chorus', confidence: 0.96, lyricCue: 'So You can use me' },
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Outro', confidence: 0.97, lyricCue: 'I give myself to You' },
  { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Outro', confidence: 0.92, lyricCue: 'To You I belong' },
  { degree: 4, quality: 'add9', rootSemitoneOffset: 5, beats: 4, section: 'Outro', confidence: 0.69, lyricCue: '(Soft ending chord)' },
  { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 8, section: 'Outro', confidence: 0.98, lyricCue: '(Hold final chord)' },
];

const igmBuilt = buildTimedChords(63, igmRaw, 'igm');

// Compute sections dynamically from chords so loops align accurately
function buildSections(chords: ChordEvent[]): SongSection[] {
  const result: SongSection[] = [];
  for (const ch of chords) {
    const prev = result[result.length - 1];
    if (!prev || prev.name !== ch.section) {
      result.push({
        id: `sec-${ch.section.toLowerCase().replace(/\s+/g, '-')}-${result.length}`,
        name: ch.section,
        startTime: ch.startTime,
        endTime: ch.startTime + ch.duration,
      });
    } else {
      prev.endTime = Number((ch.startTime + ch.duration).toFixed(2));
    }
  }
  return result;
}

const igmLyrics: LyricLine[] = [
  { id: 'l-1', startTime: 0, endTime: 15.2, text: 'Instrumental intro...', section: 'Intro' },
  { id: 'l-2', startTime: 15.2, endTime: 30.48, text: 'Preparing to sing...', section: 'Intro' },
  { id: 'l-3', startTime: 30.48, endTime: 38.1, text: 'I give myself away...', section: 'Chorus' },
  { id: 'l-4', startTime: 38.1, endTime: 45.72, text: 'So You can use me...', section: 'Chorus' },
  { id: 'l-5', startTime: 45.72, endTime: 53.33, text: 'I give myself away...', section: 'Chorus' },
  { id: 'l-6', startTime: 53.33, endTime: 60.95, text: 'So You can use me...', section: 'Chorus' },
  { id: 'l-7', startTime: 60.95, endTime: 68.57, text: 'Here I am, here I stand...', section: 'Verse 1' },
  { id: 'l-8', startTime: 68.57, endTime: 76.19, text: 'Lord, my life is in Your hands...', section: 'Verse 1' },
  { id: 'l-9', startTime: 76.19, endTime: 83.81, text: 'Lord, I am longing to see...', section: 'Verse 1' },
  { id: 'l-10', startTime: 83.81, endTime: 91.43, text: 'Your desires revealed in me...', section: 'Verse 1' },
  { id: 'l-11', startTime: 91.43, endTime: 106.67, text: 'I give myself away, so You can use me...', section: 'Chorus 2' },
  { id: 'l-12', startTime: 106.67, endTime: 121.9, text: 'I give myself away, so You can use me...', section: 'Chorus 2' },
  { id: 'l-13', startTime: 121.9, endTime: 129.52, text: 'My life is not my own...', section: 'Bridge' },
  { id: 'l-14', startTime: 129.52, endTime: 137.14, text: 'To You I belong, I give myself to You...', section: 'Bridge' },
  { id: 'l-15', startTime: 137.14, endTime: 152.38, text: 'My life is not my own, to You I belong...', section: 'Bridge' },
  { id: 'l-16', startTime: 152.38, endTime: 167.62, text: 'Take my heart, take my life as a living sacrifice...', section: 'Verse 2' },
  { id: 'l-17', startTime: 167.62, endTime: 182.86, text: 'I give myself away, so You can use me...', section: 'Final Chorus' },
  { id: 'l-18', startTime: 182.86, endTime: igmBuilt.totalSec, text: 'I give myself to You...', section: 'Outro' },
];

// Scale igm duration display neatly to 4:18 (258s) matching spec
const evenNowBuilt = buildTimedChords(
  72,
  [
    { degree: 1, quality: 'maj7', rootSemitoneOffset: 0, beats: 4, section: 'Intro', confidence: 0.92, lyricCue: '(Soft keys intro)' },
    { degree: 4, quality: 'maj7', rootSemitoneOffset: 5, beats: 4, section: 'Intro', confidence: 0.88, lyricCue: '(Pad enters)' },
    { degree: 6, quality: 'min7', rootSemitoneOffset: 9, beats: 4, section: 'Chorus', confidence: 0.93, lyricCue: 'Even now, You are faithful' },
    { degree: 5, quality: 'sus4', rootSemitoneOffset: 7, beats: 2, section: 'Chorus', confidence: 0.71, lyricCue: 'Even now' },
    { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 2, section: 'Chorus', confidence: 0.94, lyricCue: 'in the storm' },
    { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, section: 'Chorus', confidence: 0.96, lyricCue: 'I will lift my hands' },
    { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, section: 'Chorus', confidence: 0.91, lyricCue: 'and give You praise' },
    { degree: 2, quality: 'min7', rootSemitoneOffset: 2, beats: 4, section: 'Bridge', confidence: 0.68, lyricCue: 'Through every valley' },
    { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, section: 'Bridge', confidence: 0.94, lyricCue: 'Your grace remains' },
    { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 8, section: 'Outro', confidence: 0.97, lyricCue: 'Even now' },
  ],
  'en'
);

export const INITIAL_SONGS: SongItem[] = [
  {
    id: 'song-give-myself-away',
    title: 'I Give Myself Away',
    artist: 'William McDowell',
    fileName: 'i-give-myself-away.mp3',
    fileSizeBytes: 8598323,
    fileSizeLabel: '8.2 MB',
    uploadedAt: 'Dec 28, 2026',
    originalKey: 'Bb',
    durationSec: 258, // 4:18
    bpm: 63,
    beatTimes: generateBeatGrid(258, 63, 0),
    stage: 'done',
    progress: 100,
    isDemo: true,
    isSimulatedAnalysis: true,
    sections: buildSections(igmBuilt.chords),
    lyrics: igmLyrics,
    chords: igmBuilt.chords,
    lastPracticeScore: 86,
    completed: true,
  },
  {
    id: 'song-even-now',
    title: 'Even Now',
    artist: 'William McDowell ft. Tasha Cobbs',
    fileName: 'even-now.mp3',
    fileSizeBytes: 7864320,
    fileSizeLabel: '7.5 MB',
    uploadedAt: 'Dec 29, 2026',
    originalKey: 'Eb',
    durationSec: 274,
    bpm: 72,
    beatTimes: generateBeatGrid(274, 72, 0),
    stage: 'detecting_chords',
    progress: 65,
    isDemo: true,
    isSimulatedAnalysis: true,
    sections: buildSections(evenNowBuilt.chords),
    lyrics: [
      { id: 'en-l1', startTime: 0, endTime: 10, text: 'Instrumental intro...', section: 'Intro' },
      { id: 'en-l2', startTime: 10, endTime: 22, text: 'Even now, You are faithful...', section: 'Chorus' },
      { id: 'en-l3', startTime: 22, endTime: 36, text: 'I will lift my hands and praise...', section: 'Chorus' },
    ],
    chords: evenNowBuilt.chords,
  },
];

export const INITIAL_PRACTICE_HISTORY: PracticeSession[] = [
  {
    id: 'prac-1',
    songId: 'song-give-myself-away',
    songTitle: 'I Give Myself Away',
    artist: 'William McDowell',
    date: 'Dec 28, 2026',
    targetKey: 'F#',
    durationSec: 185,
    timingAccuracy: 88,
    noteAccuracy: 85,
    chordAccuracy: 86,
    overallScore: 86,
    notesPlayed: 112,
    suggestions: [
      'Hold the F# bass note 1 beat longer on the transition into C#.',
      'Smooth voice leading between D#m and B by keeping F# anchored in the right hand.',
    ],
    isMeasuredInput: true,
  },
  {
    id: 'prac-2',
    songId: 'song-give-myself-away',
    songTitle: 'I Give Myself Away',
    artist: 'William McDowell',
    date: 'Dec 24, 2026',
    targetKey: 'F#',
    durationSec: 142,
    timingAccuracy: 80,
    noteAccuracy: 83,
    chordAccuracy: 81,
    overallScore: 81,
    notesPlayed: 84,
    suggestions: ['Try Slow practice at 0.75× speed during the Chorus 2 sus4 passing chord.'],
    isMeasuredInput: true,
  },
];

export const SAVED_LESSONS_BASE_COUNT = 12;

export const PIPELINE_TECHNOLOGIES = [
  {
    name: 'BTC chord recognition',
    role: 'Bi-directional Transformer for Chords detecting root, quality, extensions, and confidence scores.',
  },
  {
    name: 'Beat-first chord detection',
    role: 'Aligns every chord change to actual detected beats instead of rigid fixed time windows.',
  },
  {
    name: 'Beat This!',
    role: 'Neural beat and downbeat tracker powering natural gospel tempo rubato handling.',
  },
  {
    name: 'Demucs + MDX',
    role: 'Hybrid source separation isolating the lead singer, backing choir, and piano accompaniment.',
  },
  {
    name: 'faster-whisper',
    role: 'Time-aligned lyric transcription synchronized word-by-word with chord transitions.',
  },
  {
    name: 'Basic Pitch',
    role: 'Polyphonic audio-to-MIDI transcription for piano reference voicings and practice comparison.',
  },
  {
    name: 'madmom',
    role: 'Downbeat tracking and rhythmic salience refinement for accurate bar counting.',
  },
];

export function generateDemoChordsForUpload(title: string, bpm: number, durationSec: number): {
  chords: ChordEvent[];
  lyrics: LyricLine[];
  sections: SongSection[];
  beatTimes: number[];
} {
  const safeDuration = Math.max(48, Math.min(durationSec, 420));
  const beatSec = 60 / bpm;
  const pattern: Array<{
    degree: number;
    quality: ChordEvent['quality'];
    rootSemitoneOffset: number;
    beats: number;
    confidence: number;
  }> = [
    { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, confidence: 0.94 },
    { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 4, confidence: 0.92 },
    { degree: 6, quality: 'min7', rootSemitoneOffset: 9, beats: 4, confidence: 0.89 },
    { degree: 4, quality: 'maj', rootSemitoneOffset: 5, beats: 4, confidence: 0.91 },
    { degree: 1, quality: 'maj', rootSemitoneOffset: 0, beats: 4, confidence: 0.67 },
    { degree: 5, quality: 'sus4', rootSemitoneOffset: 7, beats: 2, confidence: 0.7 },
    { degree: 5, quality: 'maj', rootSemitoneOffset: 7, beats: 2, confidence: 0.9 },
    { degree: 4, quality: 'maj7', rootSemitoneOffset: 5, beats: 4, confidence: 0.86 },
  ];

  const sectionNames = ['Intro', 'Verse 1', 'Chorus', 'Verse 2', 'Bridge', 'Chorus', 'Outro'];
  const chords: ChordEvent[] = [];
  let cursor = 0;
  let idx = 0;
  while (cursor < safeDuration - beatSec) {
    const p = pattern[idx % pattern.length];
    const secIdx = Math.min(sectionNames.length - 1, Math.floor((cursor / safeDuration) * sectionNames.length));
    const duration = Number(Math.min(p.beats * beatSec, safeDuration - cursor).toFixed(2));
    chords.push({
      id: `up-${Date.now()}-${idx}`,
      degree: p.degree,
      quality: p.quality,
      rootSemitoneOffset: p.rootSemitoneOffset,
      startTime: Number(cursor.toFixed(2)),
      duration,
      beats: p.beats,
      section: sectionNames[secIdx],
      confidence: p.confidence,
      lyricCue:
        secIdx === 0
          ? '(Simulated intro cue)'
          : secIdx === sectionNames.length - 1
            ? '(Final chord hold)'
            : `${title} — ${sectionNames[secIdx]}`,
    });
    cursor += duration;
    idx++;
  }

  const sections = buildSections(chords);
  const lyrics: LyricLine[] = sections.map((sec, i) => ({
    id: `up-lyr-${i}`,
    startTime: sec.startTime,
    endTime: sec.endTime,
    section: sec.name,
    text:
      sec.name === 'Intro'
        ? 'Listening to piano intro (simulated mode)...'
        : sec.name === 'Outro'
          ? 'Ending gently on the tonic...'
          : `${title} (${sec.name}) — follow highlighted keys`,
  }));

  return {
    chords,
    lyrics,
    sections,
    beatTimes: generateBeatGrid(safeDuration, bpm, 0),
  };
}
