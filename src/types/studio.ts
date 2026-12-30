export type MusicalKey =
  | 'C'
  | 'C#'
  | 'Db'
  | 'D'
  | 'Eb'
  | 'E'
  | 'F'
  | 'F#'
  | 'Gb'
  | 'G'
  | 'Ab'
  | 'A'
  | 'Bb'
  | 'B';

export type CanonicalKey =
  | 'C'
  | 'C#'
  | 'D'
  | 'Eb'
  | 'E'
  | 'F'
  | 'F#'
  | 'G'
  | 'Ab'
  | 'A'
  | 'Bb'
  | 'B';

export type ChordQuality =
  | 'maj'
  | 'min'
  | '7'
  | 'maj7'
  | 'min7'
  | 'sus4'
  | 'sus2'
  | 'add9'
  | 'dim'
  | 'dim7'
  | 'aug'
  | '6'
  | 'min6';

export type ProcessingStage =
  | 'queued'
  | 'uploading'
  | 'separating_vocals'
  | 'detecting_chords'
  | 'timing_lyrics'
  | 'building_video'
  | 'done'
  | 'failed';

export type ChordComplexity = 'simple' | 'intermediate' | 'best';

export type PlayingStyle =
  | 'stripped'
  | 'flowing'
  | 'full_pianist'
  | 'worship_swell'
  | 'gospel_bounce'
  | 'call_response'
  | 'quartal_neo'
  | 'sunday_shout';

export type VoiceProfile =
  | 'gospel_grand'
  | 'bright_stage'
  | 'rhodes_ep'
  | 'dx_worship'
  | 'felt_intimate'
  | 'hammond_b3'
  | 'piano_pad'
  | 'church_upright'
  | 'approved'
  | 'original_lead'
  | 'warm_tenor'
  | 'soft_soprano';

export const PIANO_VOICE_OPTIONS: Array<{ value: VoiceProfile; label: string; description: string }> = [
  { value: 'gospel_grand', label: 'Gospel Grand (Default)', description: 'Warm rich concert grand' },
  { value: 'bright_stage', label: 'Bright Stage Grand', description: 'Crisp live sanctuary cut' },
  { value: 'rhodes_ep', label: 'Vintage Rhodes EP', description: 'Warm bell tines + shimmer' },
  { value: 'dx_worship', label: 'DX Worship Keys', description: 'Silky 90s gospel FM EP' },
  { value: 'felt_intimate', label: 'Intimate Felt Piano', description: 'Soft mellow prayer warmth' },
  { value: 'hammond_b3', label: 'Gospel B3 Organ', description: 'Warm drawbar organ stack' },
  { value: 'piano_pad', label: 'Grand + Shimmer Pad', description: 'Piano blended with fifth pad' },
  { value: 'church_upright', label: 'Church Upright', description: 'Woody authentic Sunday tone' },
];

export const PLAYING_STYLE_OPTIONS: Array<{ value: PlayingStyle; label: string; description: string }> = [
  { value: 'stripped', label: 'Stripped (Default)', description: 'One sustained chord per change' },
  { value: 'flowing', label: 'Flowing', description: 'Gentle rolled worship spread' },
  { value: 'full_pianist', label: 'Full pianist', description: 'Lush spread + mid-bar lift' },
  { value: 'worship_swell', label: 'Worship Swell', description: 'Ambient bloom + high sparkle' },
  { value: 'gospel_bounce', label: 'Gospel Bounce', description: 'Rhythmic on-beat chord chops' },
  { value: 'call_response', label: 'Call & Response', description: 'Bass anchor + upper echo' },
  { value: 'quartal_neo', label: 'Neo-Soul / Quartal', description: 'Stacked 4th gospel voicings' },
  { value: 'sunday_shout', label: 'Sunday Praise Shout', description: 'Bright driving octave stabs' },
];

export interface ChordEvent {
  id: string;
  degree: number;
  quality: ChordQuality;
  rootSemitoneOffset: number;
  bassSemitoneOffset?: number;
  startTime: number;
  duration: number;
  beats: number;
  section: string;
  confidence: number;
  manuallyEdited?: boolean;
  lyricCue?: string;
}

export interface LyricLine {
  id: string;
  startTime: number;
  endTime: number;
  text: string;
  section: string;
}

export interface SongSection {
  id: string;
  name: string;
  startTime: number;
  endTime: number;
}

export type AudioMixMode = 'full' | 'vocals_drums';

export interface StemUrls {
  leadVocalsUrl?: string;
  backingChoirUrl?: string;
  drumsUrl?: string;
  instrumentsUrl?: string;
}

export interface SeparatedStemsBuffers {
  vocals: AudioBuffer;
  drums: AudioBuffer;
  instruments: AudioBuffer;
  sampleRate: number;
  durationSec: number;
}

export interface SongItem {
  id: string;
  title: string;
  artist: string;
  fileName: string;
  fileSizeBytes: number;
  fileSizeLabel: string;
  uploadedAt: string;
  originalKey: CanonicalKey;
  durationSec: number;
  bpm: number;
  beatTimes: number[];
  stage: ProcessingStage;
  progress: number;
  errorMessage?: string;
  audioObjectUrl?: string;
  stems?: StemUrls;
  /** True when real client-side STFT HPSS stem separation completed for this track */
  hasLocalSeparatedStems?: boolean;
  isDemo?: boolean;
  isSimulatedAnalysis: boolean;
  isLocalDspAnalysis?: boolean;
  sections: SongSection[];
  lyrics: LyricLine[];
  chords: ChordEvent[];
  lastPracticeScore?: number;
  completed?: boolean;
}

export interface StudioSettings {
  targetKey: CanonicalKey;
  chordComplexity: ChordComplexity;
  playingStyle: PlayingStyle;
  voiceProfile: VoiceProfile;
  /** 'full' = balanced song mix, 'vocals_drums' = mute original instruments completely */
  audioMixMode: AudioMixMode;
  /** Play studio guide piano chords during playback */
  guidePianoEnabled: boolean;
  /** Subtle gospel pocket drums following detected beats for demo songs without uploaded audio */
  demoDrumsEnabled: boolean;
  /** Independent Studio Piano volume (0..1.5) — NEVER muted by vocals/drums mixer */
  pianoVolume: number;
  /** Original song Singers volume (0..1.5) */
  vocalsVolume: number;
  /** Original song Drums volume (0..1.5) */
  drumsVolume: number;
  /** Original song Instruments (keys/guitars/pads/bass) volume (0..1) */
  instrumentsVolume: number;
  removeBackingChoir: boolean;
  lyricsOnChords: boolean;
  practiceSheet: boolean;
  soundEnabled: boolean;
  slowPracticeRate: number;
  showNoteLabels: boolean;
}

export interface PracticeSession {
  id: string;
  songId: string;
  songTitle: string;
  artist: string;
  date: string;
  targetKey: CanonicalKey;
  durationSec: number;
  timingAccuracy: number;
  noteAccuracy: number;
  chordAccuracy: number;
  overallScore: number;
  notesPlayed: number;
  suggestions: string[];
  isMeasuredInput: boolean;
}

export interface VoicingResult {
  leftHandMidi: number[];
  rightHandMidi: number[];
  chordSymbol: string;
  rootName: string;
  bassName?: string;
  qualityLabel: string;
  romanNumeral: string;
  numberLabel: string;
  leftHandNotes: string[];
  rightHandNotes: string[];
}

export type ActiveModal =
  | null
  | 'video_export'
  | 'practice_check'
  | 'my_lessons'
  | 'chord_sheet'
  | 'help';

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  description?: string;
}
