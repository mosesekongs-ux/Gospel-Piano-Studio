import { generateDemoChordsForUpload } from '@/src/data/sampleSongs';
import { analyzeUploadedAudioFile } from '@/src/services/audioAnalyzer';
import { audioEngine } from '@/src/services/audioEngine';
import { separateAudioStemsOffline } from '@/src/services/stemSeparator';
import { ProcessingStage, SongItem } from '@/src/types/studio';

export interface PipelineProgressEvent {
  stage: ProcessingStage;
  progress: number;
  message: string;
}

export const STAGE_LABELS: Record<ProcessingStage, string> = {
  queued: 'Queued',
  uploading: 'Uploading',
  separating_vocals: 'Separating vocals & drums',
  detecting_chords: 'Detecting beat-first chords',
  timing_lyrics: 'Timing lyrics',
  building_video: 'Building video',
  done: 'Done',
  failed: 'Failed',
};

export interface ProcessingBackendAdapter {
  isRealBackendConfigured: boolean;
  processSong: (
    song: SongItem,
    onProgress: (evt: PipelineProgressEvent) => void,
    options?: { simulateFailure?: boolean; file?: File }
  ) => Promise<Partial<SongItem>>;
}

const API_BASE = (import.meta.env.VITE_PROCESSING_API_URL as string | undefined) || '';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const processingPipeline: ProcessingBackendAdapter = {
  isRealBackendConfigured: Boolean(API_BASE),

  async processSong(song, onProgress, options) {
    if (API_BASE) {
      onProgress({
        stage: 'uploading',
        progress: 10,
        message: 'Connecting to processing backend...',
      });
      const response = await fetch(`${API_BASE}/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: song.title,
          artist: song.artist,
          fileName: song.fileName,
        }),
      });
      if (!response.ok) {
        throw new Error(`Backend processing failed with status ${response.status}`);
      }
      return (await response.json()) as Partial<SongItem>;
    }

    onProgress({ stage: 'queued', progress: 4, message: 'Queued for analysis...' });
    await sleep(180);

    onProgress({ stage: 'uploading', progress: 14, message: 'Decoding audio buffer...' });

    if (options?.simulateFailure) {
      throw new Error(
        'Beat-first chord alignment timed out (simulated error). Click Retry to run again.'
      );
    }

    // 1. Decode once, then run v2 Stereo Phase-Coherent STFT HPSS 3-Stem Separation
    let decodedBuffer: AudioBuffer | undefined;
    let separatedStems: Awaited<ReturnType<typeof separateAudioStemsOffline>> | undefined;
    let hasLocalSeparatedStems = false;
    if (options?.file) {
      try {
        const arrayBuf = await options.file.arrayBuffer();
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const tempCtx = new AudioCtx();
          decodedBuffer = await tempCtx.decodeAudioData(arrayBuf);
          tempCtx.close().catch(() => {});

          onProgress({
            stage: 'separating_vocals',
            progress: 22,
            message: 'Isolating singers, drums & stereo instruments...',
          });

          separatedStems = await separateAudioStemsOffline(decodedBuffer, (pct) => {
            const mapped = 22 + Math.round(pct * 0.36); // 22% -> 58%
            onProgress({
              stage: 'separating_vocals',
              progress: mapped,
              message: `Separating singers & drums (${pct}%)...`,
            });
          });
          audioEngine.storeSeparatedStems(song.id, separatedStems);
          hasLocalSeparatedStems = true;
        }
      } catch {
        hasLocalSeparatedStems = false;
      }
    }

    onProgress({
      stage: 'detecting_chords',
      progress: 64,
      message: 'Tracking exact beats, downbeats & Viterbi chords...',
    });

    // 2. Stem-guided DP beat tracker, downbeat alignment & Viterbi on-beat chord decoding
    let dspResult = null;
    if (options?.file || decodedBuffer) {
      dspResult = await analyzeUploadedAudioFile({
        file: options?.file,
        decodedBuffer,
        stems: separatedStems,
        title: song.title,
      });
    }

    onProgress({
      stage: 'timing_lyrics',
      progress: 86,
      message: dspResult
        ? `Aligned ${dspResult.chords.length} chords at ${dspResult.bpm} BPM (${dspResult.originalKey} detected)`
        : 'Aligning lyrics to beat grid...',
    });
    await sleep(220);

    onProgress({
      stage: 'building_video',
      progress: 96,
      message: 'Ready for F# transposed playback...',
    });
    await sleep(160);

    if (dspResult && dspResult.chords.length > 0) {
      onProgress({
        stage: 'done',
        progress: 100,
        message: `Ready · Detected ${dspResult.originalKey} at ${dspResult.bpm} BPM`,
      });
      return {
        durationSec: dspResult.durationSec,
        bpm: dspResult.bpm,
        originalKey: dspResult.originalKey,
        beatTimes: dspResult.beatTimes,
        chords: dspResult.chords,
        lyrics: dspResult.lyrics,
        sections: dspResult.sections,
        stage: 'done',
        progress: 100,
        hasLocalSeparatedStems,
        isSimulatedAnalysis: false,
        isLocalDspAnalysis: true,
        errorMessage: undefined,
      };
    }

    const generated =
      song.chords.length > 0
        ? {
            chords: song.chords,
            lyrics: song.lyrics,
            sections: song.sections,
            beatTimes: song.beatTimes,
          }
        : generateDemoChordsForUpload(song.title, song.bpm, song.durationSec);

    onProgress({
      stage: 'done',
      progress: 100,
      message: 'Ready to play',
    });

    return {
      ...generated,
      stage: 'done',
      progress: 100,
      hasLocalSeparatedStems,
      isSimulatedAnalysis: true,
      isLocalDspAnalysis: false,
      errorMessage: undefined,
    };
  },
};
