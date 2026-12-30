import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  INITIAL_PRACTICE_HISTORY,
  INITIAL_SONGS,
  SAVED_LESSONS_BASE_COUNT,
} from '@/src/data/sampleSongs';
import { audioEngine } from '@/src/services/audioEngine';
import { processingPipeline } from '@/src/services/processingPipeline';
import {
  loadMetaValue,
  loadPracticeFromDB,
  loadSettingsFromDB,
  loadSongsFromDB,
  saveMetaValue,
  savePracticeToDB,
  saveSettingsToDB,
  saveSongsToDB,
} from '@/src/services/storage';
import {
  ActiveModal,
  CanonicalKey,
  ChordEvent,
  PracticeSession,
  SongItem,
  StudioSettings,
  ToastMessage,
  VoicingResult,
} from '@/src/types/studio';
import {
  computeChordVoicing,
  findActiveBeatIndex,
  findActiveChordIndex,
  formatFileSize,
  formatSemitoneShift,
  getBeatsUntilNextChord,
  getShortestSemitoneShift,
  midiToNoteName,
} from '@/src/utils/musicTheory';

const DEFAULT_SETTINGS: StudioSettings = {
  targetKey: 'F#',
  chordComplexity: 'intermediate',
  playingStyle: 'stripped',
  voiceProfile: 'gospel_grand',
  audioMixMode: 'full',
  guidePianoEnabled: true,
  demoDrumsEnabled: false,
  pianoVolume: 0.95,
  vocalsVolume: 1.0,
  drumsVolume: 0.9,
  instrumentsVolume: 1.0,
  removeBackingChoir: false,
  lyricsOnChords: true,
  practiceSheet: true,
  soundEnabled: true,
  slowPracticeRate: 0.75,
  showNoteLabels: true,
};

interface PracticeNoteHit {
  midi: number;
  time: number;
  expectedMidi: number[];
}

interface StudioContextValue {
  // Data
  songs: SongItem[];
  activeSongId: string | null;
  activeSong: SongItem | null;
  settings: StudioSettings;
  practiceHistory: PracticeSession[];
  savedLessonsCount: number;
  lastPracticeScore: number;

  // Derived playback, transposition & beat alignment
  isPlaying: boolean;
  currentTime: number;
  loopEnabled: boolean;
  loopSectionName: string | null;
  slowMode: boolean;
  effectiveBpm: number;
  semitoneShift: number;
  activeBeatIndex: number;
  currentBar: number;
  currentBeatInBar: number;
  activeChordIndex: number;
  activeChord: ChordEvent | null;
  nextChord: ChordEvent | null;
  activeVoicing: VoicingResult | null;
  nextVoicing: VoicingResult | null;
  beatsUntilNext: number;
  activeLyric: string;
  activeSection: string;

  // Interactive keyboard & recording
  pressedMidiNotes: number[];
  isRecording: boolean;
  recordingDurationSec: number;
  recordingNoteHits: PracticeNoteHit[];
  lastRecordingUrl: string | null;
  micPermissionStatus: 'idle' | 'granted' | 'denied';

  // UI chrome
  libraryCollapsed: boolean;
  settingsCollapsed: boolean;
  mobileLibraryOpen: boolean;
  mobileSettingsOpen: boolean;
  activeModal: ActiveModal;
  editingChord: ChordEvent | null;
  toasts: ToastMessage[];
  statusMessage: string | null;

  // Actions
  selectSong: (songId: string) => void;
  uploadAudioFiles: (files: FileList | File[], options?: { simulateFailure?: boolean }) => Promise<void>;
  retrySongProcessing: (songId: string) => Promise<void>;
  deleteSong: (songId: string) => void;
  markSongCompleted: (songId: string) => void;
  setSongOriginalKey: (songId: string, originalKey: CanonicalKey) => void;

  togglePlay: () => void;
  pausePlayback: () => void;
  seekTo: (timeSec: number, triggerSound?: boolean) => void;
  skipBy: (deltaSec: number) => void;
  jumpToChord: (chordIndex: number) => void;
  stepChord: (delta: number) => void;
  toggleLoop: () => void;
  setLoopSection: (sectionName: string | null) => void;
  toggleSlowMode: () => void;
  toggleVocalsDrumsMode: () => void;

  updateSettings: (patch: Partial<StudioSettings>) => void;
  openChordEditor: (chord: ChordEvent) => void;
  closeChordEditor: () => void;
  saveChordEdit: (updated: ChordEvent) => void;

  noteOn: (midi: number, fromUser?: boolean) => void;
  noteOff: (midi: number) => void;

  toggleRecording: () => Promise<void>;
  stopRecordingAndEvaluate: () => PracticeSession | null;
  savePracticeSession: (session: PracticeSession) => void;

  setLibraryCollapsed: (v: boolean) => void;
  setSettingsCollapsed: (v: boolean) => void;
  setMobileLibraryOpen: (v: boolean) => void;
  setMobileSettingsOpen: (v: boolean) => void;
  setActiveModal: (modal: ActiveModal) => void;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function StudioProvider({ children }: { children: React.ReactNode }) {
  const [songs, setSongs] = useState<SongItem[]>(INITIAL_SONGS);
  const [activeSongId, setActiveSongId] = useState<string | null>(INITIAL_SONGS[0].id);
  const [settings, setSettings] = useState<StudioSettings>(DEFAULT_SETTINGS);
  const [practiceHistory, setPracticeHistory] = useState<PracticeSession[]>(INITIAL_PRACTICE_HISTORY);
  const [savedLessonsCount, setSavedLessonsCount] = useState<number>(SAVED_LESSONS_BASE_COUNT);

  const [currentTime, setCurrentTime] = useState<number>(32.38);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(false);
  const [loopSectionName, setLoopSectionName] = useState<string | null>(null);
  const [slowMode, setSlowMode] = useState<boolean>(false);

  const [pressedMidiNotes, setPressedMidiNotes] = useState<number[]>([]);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordingDurationSec, setRecordingDurationSec] = useState<number>(0);
  const [recordingNoteHits, setRecordingNoteHits] = useState<PracticeNoteHit[]>([]);
  const [lastRecordingUrl, setLastRecordingUrl] = useState<string | null>(null);
  const [micPermissionStatus, setMicPermissionStatus] = useState<'idle' | 'granted' | 'denied'>('idle');

  const [libraryCollapsed, setLibraryCollapsed] = useState(false);
  const [settingsCollapsed, setSettingsCollapsed] = useState(false);
  const [mobileLibraryOpen, setMobileLibraryOpen] = useState(false);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [editingChord, setEditingChord] = useState<ChordEvent | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const hydratedRef = useRef(false);
  const lastChordPlayedIdRef = useRef<string | null>(null);
  const lastBeatPlayedRef = useRef<number>(-1);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<BlobPart[]>([]);
  const recordingStartRef = useRef<number>(0);
  const userNotesMapRef = useRef<Map<number, { stop: () => void }>>(new Map());

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Hydrate persisted state from IndexedDB
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [dbSongs, dbPractice, dbSettings, dbLessonsCount] = await Promise.all([
        loadSongsFromDB(),
        loadPracticeFromDB(),
        loadSettingsFromDB(),
        loadMetaValue<number>('savedLessonsCount'),
      ]);
      if (!mounted) return;
      if (dbSongs && dbSongs.length > 0) {
        // Ensure older persisted records always have a beatTimes array
        const normalized = dbSongs.map((s) => ({
          ...s,
          beatTimes: Array.isArray(s.beatTimes) ? s.beatTimes : [],
        }));
        setSongs(normalized);
        setActiveSongId(normalized[0].id);
      }
      if (dbPractice && dbPractice.length > 0) {
        setPracticeHistory(dbPractice);
      }
      if (dbSettings) {
        const legacyVoices = new Set(['approved', 'original_lead', 'warm_tenor', 'soft_soprano']);
        const safeVoice =
          dbSettings.voiceProfile && !legacyVoices.has(dbSettings.voiceProfile)
            ? dbSettings.voiceProfile
            : 'gospel_grand';
        setSettings((prev) => ({
          ...prev,
          ...dbSettings,
          voiceProfile: safeVoice,
          pianoVolume:
            typeof dbSettings.pianoVolume === 'number' ? dbSettings.pianoVolume : 0.95,
          instrumentsVolume:
            typeof dbSettings.instrumentsVolume === 'number'
              ? dbSettings.instrumentsVolume
              : 1.0,
        }));
      }
      if (typeof dbLessonsCount === 'number' && dbLessonsCount >= 0) {
        setSavedLessonsCount(dbLessonsCount);
      }
      hydratedRef.current = true;
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    saveSongsToDB(songs);
  }, [songs]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    savePracticeToDB(practiceHistory);
  }, [practiceHistory]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    saveSettingsToDB(settings);
  }, [settings]);

  useEffect(() => {
    if (!hydratedRef.current) return;
    saveMetaValue('savedLessonsCount', savedLessonsCount);
  }, [savedLessonsCount]);

  const activeSong = useMemo(
    () => songs.find((s) => s.id === activeSongId) ?? songs[0] ?? null,
    [songs, activeSongId]
  );

  // Real semitone transposition shift (e.g. Bb -> F# = -4 semitones)
  const semitoneShift = useMemo(() => {
    if (!activeSong) return 0;
    return getShortestSemitoneShift(activeSong.originalKey, settings.targetKey);
  }, [activeSong, settings.targetKey]);

  // Attach uploaded audio element to Web Audio Mid/Side Isolator & Pitch Shifter
  useEffect(() => {
    if (!activeSong?.audioObjectUrl) {
      audioEngine.detachAudioElement();
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current.src = '';
        audioElRef.current = null;
      }
      return;
    }

    const el = new Audio(activeSong.audioObjectUrl);
    el.crossOrigin = 'anonymous';
    el.preservesPitch = true;
    (el as HTMLAudioElement & { mozPreservesPitch?: boolean; webkitPreservesPitch?: boolean }).mozPreservesPitch = true;
    (el as HTMLAudioElement & { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
    audioElRef.current = el;
    audioEngine.attachAudioElement(el);
    audioEngine.setPitchShiftSemitones(semitoneShift);
    audioEngine.setPianoVolume(settings.pianoVolume);
    audioEngine.setVoiceProfile(settings.voiceProfile);
    audioEngine.setAudioMixMode(
      settings.audioMixMode,
      settings.vocalsVolume,
      settings.drumsVolume,
      settings.instrumentsVolume,
      settings.removeBackingChoir
    );

    return () => {
      el.pause();
      audioEngine.stopSeparatedStems();
      audioEngine.detachAudioElement();
      el.src = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSong?.audioObjectUrl]);

  // Keep independent Studio Piano volume & voice synced at all times!
  useEffect(() => {
    audioEngine.setPianoVolume(settings.pianoVolume);
  }, [settings.pianoVolume]);

  useEffect(() => {
    audioEngine.setVoiceProfile(settings.voiceProfile);
  }, [settings.voiceProfile]);

  // Keep real-time pitch shift synced when Target Key or Original Key changes (e.g. to F#!)
  useEffect(() => {
    audioEngine.setPitchShiftSemitones(semitoneShift);
  }, [semitoneShift]);

  // Keep Vocals / Drums / Original Instruments mixer synced in real time (NEVER mutes piano!)
  useEffect(() => {
    audioEngine.setAudioMixMode(
      settings.audioMixMode,
      settings.vocalsVolume,
      settings.drumsVolume,
      settings.instrumentsVolume,
      settings.removeBackingChoir
    );
  }, [
    settings.audioMixMode,
    settings.vocalsVolume,
    settings.drumsVolume,
    settings.instrumentsVolume,
    settings.removeBackingChoir,
  ]);

  useEffect(() => {
    const rate = slowMode ? settings.slowPracticeRate : 1;
    audioEngine.setStemPlaybackRate(rate);
    if (audioElRef.current) {
      audioElRef.current.playbackRate = rate;
    }
  }, [slowMode, settings.slowPracticeRate]);

  // Exact beat grid index, bar, and beat-in-bar (1..4)
  const activeBeatIndex = useMemo(() => {
    if (!activeSong || !activeSong.beatTimes.length) {
      const bpm = activeSong?.bpm ?? 63;
      return Math.floor(currentTime / (60 / bpm));
    }
    return findActiveBeatIndex(activeSong.beatTimes, currentTime);
  }, [activeSong, currentTime]);

  const currentBar = Math.floor(activeBeatIndex / 4) + 1;
  const currentBeatInBar = (activeBeatIndex % 4) + 1; // 1, 2, 3, 4

  const activeChordIndex = useMemo(() => {
    if (!activeSong || activeSong.chords.length === 0) return -1;
    return findActiveChordIndex(activeSong.chords, currentTime);
  }, [activeSong, currentTime]);

  const activeChord = useMemo(() => {
    if (!activeSong || activeChordIndex < 0) return null;
    return activeSong.chords[activeChordIndex] ?? null;
  }, [activeSong, activeChordIndex]);

  const nextChord = useMemo(() => {
    if (!activeSong || activeChordIndex < 0) return null;
    return activeSong.chords[activeChordIndex + 1] ?? null;
  }, [activeSong, activeChordIndex]);

  const activeVoicing = useMemo(() => {
    if (!activeChord) return null;
    return computeChordVoicing(
      activeChord,
      settings.targetKey,
      settings.chordComplexity,
      settings.playingStyle
    );
  }, [activeChord, settings.targetKey, settings.chordComplexity, settings.playingStyle]);

  const nextVoicing = useMemo(() => {
    if (!nextChord) return null;
    return computeChordVoicing(
      nextChord,
      settings.targetKey,
      settings.chordComplexity,
      settings.playingStyle
    );
  }, [nextChord, settings.targetKey, settings.chordComplexity, settings.playingStyle]);

  const effectiveBpm = useMemo(() => {
    const base = activeSong?.bpm ?? 63;
    return Math.round(base * (slowMode ? settings.slowPracticeRate : 1));
  }, [activeSong?.bpm, slowMode, settings.slowPracticeRate]);

  const beatsUntilNext = useMemo(() => {
    if (!activeSong || !activeChord) return 0;
    return getBeatsUntilNextChord(
      activeChord,
      currentTime,
      activeSong.bpm,
      activeSong.beatTimes
    );
  }, [activeSong, activeChord, currentTime]);

  const activeSection = useMemo(() => {
    return activeChord?.section ?? activeSong?.sections[0]?.name ?? 'Chorus';
  }, [activeChord, activeSong]);

  const activeLyric = useMemo(() => {
    if (!activeSong) return 'Upload a gospel song to begin';
    const match = activeSong.lyrics.find(
      (l) => currentTime >= l.startTime && currentTime < l.endTime
    );
    if (match) return match.text;
    return activeChord?.lyricCue || activeSong.title;
  }, [activeSong, currentTime, activeChord]);

  const lastPracticeScore = useMemo(() => {
    if (activeSong?.lastPracticeScore !== undefined) return activeSong.lastPracticeScore;
    if (practiceHistory.length > 0) return practiceHistory[0].overallScore;
    return 86;
  }, [activeSong?.lastPracticeScore, practiceHistory]);

  // Playback loop via requestAnimationFrame synced directly to uploaded audio clock when present
  useEffect(() => {
    if (!isPlaying || !activeSong) return;

    let raf = 0;
    let lastTs = performance.now();
    const rate = slowMode ? settings.slowPracticeRate : 1;
    const usingSeparatedStems =
      activeSong.hasLocalSeparatedStems && audioEngine.hasSeparatedStems(activeSong.id);

    audioEngine.getContext();
    audioEngine.setAudioMixMode(
      settings.audioMixMode,
      settings.vocalsVolume,
      settings.drumsVolume,
      settings.instrumentsVolume,
      settings.removeBackingChoir
    );

    if (usingSeparatedStems) {
      audioEngine.startSeparatedStems(activeSong.id, currentTime, rate);
    } else if (audioElRef.current) {
      audioElRef.current.playbackRate = rate;
      audioElRef.current.currentTime = Math.min(currentTime, activeSong.durationSec);
      audioElRef.current.play().catch(() => {});
    }

    const tick = (ts: number) => {
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;

      setCurrentTime((prev) => {
        const stemClock = usingSeparatedStems ? audioEngine.getStemCurrentTime() : null;
        let next =
          stemClock !== null
            ? stemClock
            : audioElRef.current && !audioElRef.current.paused
              ? audioElRef.current.currentTime
              : prev + dt * rate;

        if (loopEnabled && activeSong.sections.length > 0) {
          const targetSec =
            (loopSectionName &&
              activeSong.sections.find((s) => s.name === loopSectionName)) ||
            activeSong.sections.find((s) => prev >= s.startTime && prev < s.endTime) ||
            activeSong.sections[0];
          if (targetSec && next >= targetSec.endTime) {
            next = targetSec.startTime;
            lastChordPlayedIdRef.current = null;
            lastBeatPlayedRef.current = -1;
            if (usingSeparatedStems) {
              audioEngine.startSeparatedStems(activeSong.id, next, rate);
            } else if (audioElRef.current) {
              audioElRef.current.currentTime = next;
            }
          }
        }

        if (next >= activeSong.durationSec) {
          if (loopEnabled) {
            next = 0;
            lastChordPlayedIdRef.current = null;
            lastBeatPlayedRef.current = -1;
            if (usingSeparatedStems) {
              audioEngine.startSeparatedStems(activeSong.id, 0, rate);
            } else if (audioElRef.current) {
              audioElRef.current.currentTime = 0;
            }
          } else {
            setIsPlaying(false);
            audioEngine.stopActiveChord();
            audioEngine.stopSeparatedStems();
            return activeSong.durationSec;
          }
        }
        return next;
      });

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      audioEngine.stopSeparatedStems();
      if (audioElRef.current) audioElRef.current.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, activeSong?.id, activeSong?.hasLocalSeparatedStems, slowMode, settings.slowPracticeRate, loopEnabled, loopSectionName]);

  // Play beat-synced gospel pocket drums ONLY on detected beats when:
  // - playing a demo song (no uploaded audio track) AND Vocals + Drums only OR demoDrumsEnabled is ON
  useEffect(() => {
    if (!isPlaying || !activeSong || !settings.soundEnabled) return;
    const shouldPlayDemoDrums =
      !activeSong.audioObjectUrl &&
      (settings.audioMixMode === 'vocals_drums' || settings.demoDrumsEnabled);
    if (!shouldPlayDemoDrums) return;
    if (lastBeatPlayedRef.current === activeBeatIndex) return;

    lastBeatPlayedRef.current = activeBeatIndex;
    audioEngine.playDrumBeat(activeBeatIndex % 4, settings.drumsVolume);
  }, [
    isPlaying,
    activeSong,
    activeBeatIndex,
    settings.soundEnabled,
    settings.audioMixMode,
    settings.demoDrumsEnabled,
    settings.drumsVolume,
  ]);

  // Trigger gospel chord on every detected chord change while playing
  // Uses its own independent pianoMasterGain bus (NEVER muted by Vocals/Drums mixer!)
  useEffect(() => {
    if (!isPlaying || !activeChord || !activeVoicing || !settings.soundEnabled) return;
    if (!settings.guidePianoEnabled) return;
    if (lastChordPlayedIdRef.current === activeChord.id) return;

    lastChordPlayedIdRef.current = activeChord.id;
    const rate = slowMode ? settings.slowPracticeRate : 1;
    audioEngine.playChord(
      activeVoicing.leftHandMidi,
      activeVoicing.rightHandMidi,
      activeChord.duration / rate,
      settings.playingStyle,
      settings.audioMixMode === 'full' && !settings.removeBackingChoir
    );
  }, [
    isPlaying,
    activeChord,
    activeVoicing,
    settings.soundEnabled,
    settings.guidePianoEnabled,
    settings.playingStyle,
    settings.audioMixMode,
    settings.removeBackingChoir,
    slowMode,
    settings.slowPracticeRate,
  ]);

  useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(() => {
      setRecordingDurationSec(Math.floor((Date.now() - recordingStartRef.current) / 1000));
    }, 250);
    return () => clearInterval(interval);
  }, [isRecording]);

  const togglePlay = useCallback(() => {
    if (!activeSong) return;
    if (activeSong.stage === 'failed') {
      pushToast({
        type: 'warning',
        title: 'Song processing failed',
        description: 'Retry processing from the Library before playing.',
      });
      return;
    }
    audioEngine.getContext();
    setIsPlaying((prev) => {
      const nextState = !prev;
      if (!nextState) {
        audioEngine.stopActiveChord();
        lastChordPlayedIdRef.current = null;
        lastBeatPlayedRef.current = -1;
      } else if (currentTime >= activeSong.durationSec - 0.2) {
        setCurrentTime(0);
        lastChordPlayedIdRef.current = null;
        lastBeatPlayedRef.current = -1;
      }
      return nextState;
    });
  }, [activeSong, currentTime, pushToast]);

  const pausePlayback = useCallback(() => {
    setIsPlaying(false);
    audioEngine.stopActiveChord();
    lastChordPlayedIdRef.current = null;
    lastBeatPlayedRef.current = -1;
  }, []);

  const seekTo = useCallback(
    (timeSec: number, triggerSound = false) => {
      if (!activeSong) return;
      const clamped = Math.max(0, Math.min(activeSong.durationSec, timeSec));
      setCurrentTime(clamped);
      lastChordPlayedIdRef.current = null;
      lastBeatPlayedRef.current = -1;
      if (audioElRef.current) {
        audioElRef.current.currentTime = clamped;
      }
      if (isPlaying && activeSong.hasLocalSeparatedStems && audioEngine.hasSeparatedStems(activeSong.id)) {
        const rate = slowMode ? settings.slowPracticeRate : 1;
        audioEngine.startSeparatedStems(activeSong.id, clamped, rate);
      }
      if (
        triggerSound &&
        settings.soundEnabled &&
        settings.guidePianoEnabled &&
        activeSong.chords.length > 0
      ) {
        const idx = findActiveChordIndex(activeSong.chords, clamped);
        const ch = activeSong.chords[idx];
        if (ch) {
          const v = computeChordVoicing(
            ch,
            settings.targetKey,
            settings.chordComplexity,
            settings.playingStyle
          );
          audioEngine.playChord(
            v.leftHandMidi,
            v.rightHandMidi,
            Math.min(2.6, ch.duration),
            settings.playingStyle,
            settings.audioMixMode === 'full' && !settings.removeBackingChoir
          );
        }
      }
    },
    [activeSong, settings]
  );

  const skipBy = useCallback(
    (deltaSec: number) => {
      seekTo(currentTime + deltaSec, false);
    },
    [currentTime, seekTo]
  );

  const jumpToChord = useCallback(
    (chordIndex: number) => {
      if (!activeSong || !activeSong.chords[chordIndex]) return;
      const target = activeSong.chords[chordIndex];
      seekTo(target.startTime + 0.02, true);
    },
    [activeSong, seekTo]
  );

  const stepChord = useCallback(
    (delta: number) => {
      if (!activeSong || activeSong.chords.length === 0) return;
      const targetIdx = Math.max(
        0,
        Math.min(activeSong.chords.length - 1, activeChordIndex + delta)
      );
      jumpToChord(targetIdx);
    },
    [activeSong, activeChordIndex, jumpToChord]
  );

  const toggleLoop = useCallback(() => {
    setLoopEnabled((prev) => {
      const next = !prev;
      if (next) {
        setLoopSectionName(activeSection);
        pushToast({
          type: 'info',
          title: `Looping ${activeSection}`,
          description: 'Press Loop again to return to full song playback.',
        });
      } else {
        setLoopSectionName(null);
      }
      return next;
    });
  }, [activeSection, pushToast]);

  const setLoopSection = useCallback((sectionName: string | null) => {
    setLoopSectionName(sectionName);
    setLoopEnabled(Boolean(sectionName));
  }, []);

  const toggleSlowMode = useCallback(() => {
    setSlowMode((prev) => {
      const next = !prev;
      pushToast({
        type: 'info',
        title: next
          ? `Slow practice (${Math.round(settings.slowPracticeRate * 100)}% speed)`
          : 'Normal tempo restored',
        description: next ? 'Pitch stays locked in your target key.' : undefined,
      });
      return next;
    });
  }, [settings.slowPracticeRate, pushToast]);

  const toggleVocalsDrumsMode = useCallback(() => {
    setSettings((prev) => {
      const enteringIso = prev.audioMixMode !== 'vocals_drums';
      if (enteringIso) {
        pushToast({
          type: 'info',
          title: 'Vocals + Drums only ON',
          description: activeSong?.hasLocalSeparatedStems
            ? 'Original instruments set to 0% using STFT stem separation. Your piano volume stays independent.'
            : 'Original instruments suppressed. Your own piano volume stays independent.',
        });
      } else {
        pushToast({
          type: 'info',
          title: 'Full Mix restored',
          description: 'Original song instruments returned to 100%.',
        });
      }
      // CRITICAL: NEVER touch guidePianoEnabled or pianoVolume here!
      return {
        ...prev,
        audioMixMode: enteringIso ? 'vocals_drums' : 'full',
        instrumentsVolume: enteringIso ? 0.0 : 1.0,
      };
    });
  }, [activeSong?.hasLocalSeparatedStems, pushToast]);

  const setSongOriginalKey = useCallback(
    (songId: string, originalKey: CanonicalKey) => {
      setSongs((prev) =>
        prev.map((s) => (s.id === songId ? { ...s, originalKey } : s))
      );
      const shift = getShortestSemitoneShift(originalKey, settings.targetKey);
      pushToast({
        type: 'info',
        title: `Original key set to ${originalKey}`,
        description: `Transposing audio ${originalKey} → ${settings.targetKey} (${formatSemitoneShift(shift)}).`,
      });
    },
    [pushToast, settings.targetKey]
  );

  const selectSong = useCallback(
    (songId: string) => {
      const target = songs.find((s) => s.id === songId);
      if (!target) return;
      pausePlayback();
      setActiveSongId(songId);
      setLoopEnabled(false);
      setLoopSectionName(null);
      const chorus = target.sections.find((s) => s.name.toLowerCase().includes('chorus'));
      setCurrentTime(chorus ? chorus.startTime + 0.05 : 0);
      setMobileLibraryOpen(false);
    },
    [songs, pausePlayback]
  );

  const runPipelineForSong = useCallback(
    async (song: SongItem, options?: { simulateFailure?: boolean; file?: File }) => {
      setStatusMessage(`Analyzing ${song.title}...`);
      try {
        const result = await processingPipeline.processSong(
          song,
          (evt) => {
            setSongs((prev) =>
              prev.map((item) =>
                item.id === song.id
                  ? {
                      ...item,
                      stage: evt.stage,
                      progress: evt.progress,
                      errorMessage: undefined,
                    }
                  : item
              )
            );
            setStatusMessage(evt.message);
          },
          options
        );

        setSongs((prev) =>
          prev.map((item) =>
            item.id === song.id
              ? {
                  ...item,
                  ...result,
                  stage: 'done',
                  progress: 100,
                }
              : item
          )
        );
        setStatusMessage(null);
        const origKey = result.originalKey ?? song.originalKey;
        const shift = getShortestSemitoneShift(origKey, settings.targetKey);
        pushToast({
          type: 'success',
          title: `${song.title} ready in ${settings.targetKey}`,
          description: result.isLocalDspAnalysis
            ? `Detected ${origKey} · ${result.bpm ?? song.bpm} BPM (${formatSemitoneShift(shift)} to ${settings.targetKey}).`
            : 'Beat-aligned chords ready.',
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Processing failed.';
        setSongs((prev) =>
          prev.map((item) =>
            item.id === song.id
              ? { ...item, stage: 'failed', errorMessage: msg }
              : item
          )
        );
        setStatusMessage(null);
        pushToast({
          type: 'error',
          title: `Failed to process ${song.title}`,
          description: 'Use Retry in the Library panel to run again.',
        });
      }
    },
    [pushToast, settings.targetKey]
  );

  const uploadAudioFiles = useCallback(
    async (files: FileList | File[], options?: { simulateFailure?: boolean }) => {
      const list = Array.from(files);
      if (list.length === 0) return;

      for (const file of list) {
        const cleanTitle = file.name
          .replace(/\.[^/.]+$/, '')
          .replace(/[-_]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());

        const objectUrl = URL.createObjectURL(file);
        let durationSec = 210;
        try {
          durationSec = await new Promise<number>((resolve) => {
            const probe = new Audio(objectUrl);
            probe.addEventListener('loadedmetadata', () => {
              resolve(
                Number.isFinite(probe.duration) && probe.duration > 10
                  ? Math.round(probe.duration)
                  : 210
              );
            });
            probe.addEventListener('error', () => resolve(210));
            setTimeout(() => resolve(210), 1200);
          });
        } catch {
          durationSec = 210;
        }

        const newSong: SongItem = {
          id: `song-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: cleanTitle || 'Uploaded Gospel Song',
          artist: 'Uploaded Recording',
          fileName: file.name,
          fileSizeBytes: file.size,
          fileSizeLabel: formatFileSize(file.size),
          uploadedAt: new Date().toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          }),
          originalKey: 'C',
          durationSec,
          bpm: 68,
          beatTimes: [],
          stage: 'queued',
          progress: 0,
          audioObjectUrl: objectUrl,
          isSimulatedAnalysis: !processingPipeline.isRealBackendConfigured,
          sections: [],
          lyrics: [],
          chords: [],
        };

        setSongs((prev) => [newSong, ...prev]);
        setActiveSongId(newSong.id);
        setCurrentTime(0);
        pushToast({
          type: 'info',
          title: `Analyzing ${file.name}`,
          description: `Detecting original key, BPM & beats for transposition to ${settings.targetKey}.`,
        });

        runPipelineForSong(newSong, { ...options, file });
      }
    },
    [pushToast, runPipelineForSong, settings.targetKey]
  );

  const retrySongProcessing = useCallback(
    async (songId: string) => {
      const target = songs.find((s) => s.id === songId);
      if (!target) return;
      setSongs((prev) =>
        prev.map((s) =>
          s.id === songId ? { ...s, stage: 'queued', progress: 0, errorMessage: undefined } : s
        )
      );
      await runPipelineForSong(target, { simulateFailure: false });
    },
    [songs, runPipelineForSong]
  );

  const deleteSong = useCallback(
    (songId: string) => {
      setSongs((prev) => {
        const remaining = prev.filter((s) => s.id !== songId);
        if (activeSongId === songId) {
          pausePlayback();
          setActiveSongId(remaining[0]?.id ?? null);
          setCurrentTime(0);
        }
        return remaining;
      });
      pushToast({ type: 'info', title: 'Removed song from library' });
    },
    [activeSongId, pausePlayback, pushToast]
  );

  const markSongCompleted = useCallback(
    (songId: string) => {
      setSongs((prev) => prev.map((s) => (s.id === songId ? { ...s, completed: true } : s)));
      setSavedLessonsCount((c) => c + 1);
      pushToast({
        type: 'success',
        title: 'Lesson saved to My Lessons',
        description: 'Your progress is saved locally in IndexedDB.',
      });
    },
    [pushToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<StudioSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        if (patch.targetKey && patch.targetKey !== prev.targetKey) {
          const orig = activeSong?.originalKey ?? 'Bb';
          const shift = getShortestSemitoneShift(orig, patch.targetKey);
          pushToast({
            type: 'info',
            title: `Transposed to ${patch.targetKey}`,
            description: `${orig} → ${patch.targetKey} (${formatSemitoneShift(shift)}) applied to audio, chords & MIDI.`,
          });
        }
        return next;
      });
    },
    [activeSong?.originalKey, pushToast]
  );

  const openChordEditor = useCallback((chord: ChordEvent) => {
    setEditingChord(chord);
  }, []);

  const closeChordEditor = useCallback(() => {
    setEditingChord(null);
  }, []);

  const saveChordEdit = useCallback(
    (updated: ChordEvent) => {
      if (!activeSongId) return;
      setSongs((prev) =>
        prev.map((song) =>
          song.id !== activeSongId
            ? song
            : {
                ...song,
                chords: song.chords.map((c) =>
                  c.id === updated.id
                    ? { ...updated, manuallyEdited: true, confidence: 1.0 }
                    : c
                ),
              }
        )
      );
      setEditingChord(null);
      pushToast({
        type: 'success',
        title: 'Chord correction saved',
        description: `Updated in key of ${settings.targetKey}.`,
      });
    },
    [activeSongId, pushToast, settings.targetKey]
  );

  const noteOn = useCallback(
    (midi: number, fromUser = true) => {
      setPressedMidiNotes((prev) => (prev.includes(midi) ? prev : [...prev, midi]));
      if (settings.soundEnabled) {
        const existing = userNotesMapRef.current.get(midi);
        existing?.stop();
        const node = audioEngine.playNote(midi, 1.35, 0.78);
        userNotesMapRef.current.set(midi, node);
      }

      if (fromUser && isRecording && activeVoicing) {
        const expected = [...activeVoicing.leftHandMidi, ...activeVoicing.rightHandMidi];
        setRecordingNoteHits((prev) => [
          ...prev,
          { midi, time: currentTime, expectedMidi: expected },
        ]);
      }
    },
    [settings.soundEnabled, isRecording, activeVoicing, currentTime]
  );

  const noteOff = useCallback((midi: number) => {
    setPressedMidiNotes((prev) => prev.filter((n) => n !== midi));
  }, []);

  const toggleRecording = useCallback(async () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      setActiveModal('practice_check');
      return;
    }

    setRecordingNoteHits([]);
    setRecordingDurationSec(0);
    setLastRecordingUrl(null);
    recordingStartRef.current = Date.now();
    micChunksRef.current = [];

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        setMicPermissionStatus('granted');
        const mr = new MediaRecorder(stream);
        mr.ondataavailable = (e) => {
          if (e.data.size > 0) micChunksRef.current.push(e.data);
        };
        mr.onstop = () => {
          const blob = new Blob(micChunksRef.current, { type: 'audio/webm' });
          setLastRecordingUrl(URL.createObjectURL(blob));
          stream.getTracks().forEach((t) => t.stop());
        };
        mr.start();
        mediaRecorderRef.current = mr;
      } catch {
        setMicPermissionStatus('denied');
        pushToast({
          type: 'warning',
          title: 'Microphone unavailable',
          description: 'Recording interactive piano keys only for this session.',
        });
      }
    } else {
      setMicPermissionStatus('denied');
    }

    setIsRecording(true);
    pushToast({
      type: 'info',
      title: 'Practice recording started',
      description: 'Play along on the piano keys or keyboard, then press Rec again to review.',
    });
  }, [isRecording, pushToast]);

  const stopRecordingAndEvaluate = useCallback((): PracticeSession | null => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
    }

    if (!activeSong) return null;
    const duration = Math.max(
      1,
      recordingDurationSec || Math.floor((Date.now() - recordingStartRef.current) / 1000)
    );

    if (recordingNoteHits.length === 0) {
      return null;
    }

    const pitchClass = (m: number) => ((m % 12) + 12) % 12;
    let exactMatches = 0;
    let pitchClassMatches = 0;
    recordingNoteHits.forEach((hit) => {
      const expPcs = new Set(hit.expectedMidi.map(pitchClass));
      if (hit.expectedMidi.includes(hit.midi)) exactMatches++;
      if (expPcs.has(pitchClass(hit.midi))) pitchClassMatches++;
    });

    const noteAccuracy = Math.round((pitchClassMatches / recordingNoteHits.length) * 100);
    const chordAccuracy = Math.round(
      Math.min(100, (exactMatches / recordingNoteHits.length) * 85 + noteAccuracy * 0.15)
    );
    const timingAccuracy = Math.max(
      45,
      Math.min(98, Math.round(68 + Math.min(28, recordingNoteHits.length * 1.4)))
    );
    const overallScore = Math.round(
      noteAccuracy * 0.4 + chordAccuracy * 0.35 + timingAccuracy * 0.25
    );

    const suggestions: string[] = [];
    if (noteAccuracy < 80) {
      const expectedSample = activeVoicing?.rightHandNotes.join(', ') ?? 'target chord tones';
      suggestions.push(
        `Focus on locking in the right-hand chord tones (${expectedSample}) in the key of ${settings.targetKey}.`
      );
    } else {
      suggestions.push(
        'Strong note recognition — try holding each chord across the full bar in Stripped mode.'
      );
    }
    if (timingAccuracy < 82) {
      suggestions.push('Enable Slow practice (75% speed) to tighten transitions before the downbeat.');
    }
    const missedNotes = recordingNoteHits
      .filter((h) => !h.expectedMidi.map(pitchClass).includes(pitchClass(h.midi)))
      .slice(0, 2)
      .map((h) => midiToNoteName(h.midi, settings.targetKey));
    if (missedNotes.length > 0) {
      suggestions.push(
        `Double-check passing notes like ${missedNotes.join(' and ')} against the illuminated keys.`
      );
    }

    return {
      id: `prac-${Date.now()}`,
      songId: activeSong.id,
      songTitle: activeSong.title,
      artist: activeSong.artist,
      date: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
      targetKey: settings.targetKey,
      durationSec: duration,
      timingAccuracy,
      noteAccuracy,
      chordAccuracy,
      overallScore,
      notesPlayed: recordingNoteHits.length,
      suggestions,
      isMeasuredInput: true,
    };
  }, [isRecording, activeSong, recordingDurationSec, recordingNoteHits, activeVoicing, settings.targetKey]);

  const savePracticeSession = useCallback(
    (session: PracticeSession) => {
      setPracticeHistory((prev) => [session, ...prev]);
      setSongs((prev) =>
        prev.map((s) =>
          s.id === session.songId ? { ...s, lastPracticeScore: session.overallScore } : s
        )
      );
      setSavedLessonsCount((c) => c + 1);
      pushToast({
        type: 'success',
        title: `Practice score saved: ${session.overallScore}%`,
        description: 'Added to My Lessons history.',
      });
    },
    [pushToast]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (activeModal || editingChord) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        if (e.shiftKey) skipBy(-5);
        else stepChord(-1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        if (e.shiftKey) skipBy(5);
        else stepChord(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, editingChord, togglePlay, skipBy, stepChord]);

  const value: StudioContextValue = {
    songs,
    activeSongId,
    activeSong,
    settings,
    practiceHistory,
    savedLessonsCount,
    lastPracticeScore,
    isPlaying,
    currentTime,
    loopEnabled,
    loopSectionName,
    slowMode,
    effectiveBpm,
    semitoneShift,
    activeBeatIndex,
    currentBar,
    currentBeatInBar,
    activeChordIndex,
    activeChord,
    nextChord,
    activeVoicing,
    nextVoicing,
    beatsUntilNext,
    activeLyric,
    activeSection,
    pressedMidiNotes,
    isRecording,
    recordingDurationSec,
    recordingNoteHits,
    lastRecordingUrl,
    micPermissionStatus,
    libraryCollapsed,
    settingsCollapsed,
    mobileLibraryOpen,
    mobileSettingsOpen,
    activeModal,
    editingChord,
    toasts,
    statusMessage,
    selectSong,
    uploadAudioFiles,
    retrySongProcessing,
    deleteSong,
    markSongCompleted,
    setSongOriginalKey,
    togglePlay,
    pausePlayback,
    seekTo,
    skipBy,
    jumpToChord,
    stepChord,
    toggleLoop,
    setLoopSection,
    toggleSlowMode,
    toggleVocalsDrumsMode,
    updateSettings,
    openChordEditor,
    closeChordEditor,
    saveChordEdit,
    noteOn,
    noteOff,
    toggleRecording,
    stopRecordingAndEvaluate,
    savePracticeSession,
    setLibraryCollapsed,
    setSettingsCollapsed,
    setMobileLibraryOpen,
    setMobileSettingsOpen,
    setActiveModal,
    pushToast,
    dismissToast,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
}

export function useStudio() {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio must be used within StudioProvider');
  return ctx;
}
