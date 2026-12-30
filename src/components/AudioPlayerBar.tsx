import React from 'react';
import {
  Drum,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Turtle,
} from 'lucide-react';
import { useStudio } from '@/src/context/StudioContext';
import { formatTime } from '@/src/utils/musicTheory';

export function AudioPlayerBar() {
  const {
    activeSong,
    isPlaying,
    currentTime,
    loopEnabled,
    loopSectionName,
    slowMode,
    isRecording,
    recordingDurationSec,
    settings,
    togglePlay,
    skipBy,
    seekTo,
    toggleLoop,
    toggleSlowMode,
    toggleVocalsDrumsMode,
    toggleRecording,
  } = useStudio();

  const duration = activeSong?.durationSec ?? 258;
  const pct = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#2A2F45] bg-[#181B2A]/95 px-3 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.35)] sm:flex-nowrap sm:gap-3 sm:px-3.5">
      {/* Primary Gold Play/Pause Button */}
      <button
        type="button"
        onClick={togglePlay}
        disabled={!activeSong}
        aria-label={isPlaying ? 'Pause playback' : 'Play playback'}
        className="inline-flex h-10 min-w-[92px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#FFB43C] px-4 text-[13.5px] font-bold text-[#10121C] shadow-[0_4px_14px_rgba(255,180,60,0.28)] transition-all hover:bg-[#FFC159] active:scale-[0.98] disabled:opacity-45"
      >
        {isPlaying ? (
          <>
            <Pause className="h-4 w-4 fill-current" />
            <span>Pause</span>
          </>
        ) : (
          <>
            <Play className="h-4 w-4 fill-current" />
            <span>Play</span>
          </>
        )}
      </button>

      {/* Back 5s Button */}
      <button
        type="button"
        onClick={() => skipBy(-5)}
        disabled={!activeSong}
        title="Back 5 seconds"
        aria-label="Back 5 seconds"
        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#30354C] bg-[#22263A] px-3 text-[13px] font-semibold text-[#F7F8FC] transition-colors hover:border-[#4A5273] hover:bg-[#292E46] disabled:opacity-45"
      >
        <RotateCcw className="h-3.5 w-3.5 text-[#CBD3E8]" />
        <span>5s</span>
      </button>

      {/* Audio Seek Bar + Timecode */}
      <div className="order-last flex w-full items-center gap-3 sm:order-none sm:flex-1">
        <div className="relative flex h-6 flex-1 items-center">
          <div className="h-[6px] w-full overflow-hidden rounded-full bg-[#2C3147]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#FF9D2E] to-[#FFB43C]"
              style={{ width: `${pct}%` }}
            />
          </div>
          <input
            type="range"
            min={0}
            max={duration}
            step={0.1}
            value={Math.min(currentTime, duration)}
            onChange={(e) => seekTo(Number(e.target.value), false)}
            aria-label="Audio seek position"
            className="studio-range absolute inset-0 h-full w-full"
          />
        </div>

        <span className="shrink-0 text-[12.5px] font-medium text-[#D6DCED] tabular-nums">
          {formatTime(currentTime)} <span className="text-[#6F7894]">/</span> {formatTime(duration)}
        </span>
      </div>

      {/* Mode Toggles */}
      <div className="ml-auto flex shrink-0 items-center gap-2 sm:ml-0">
        <button
          type="button"
          onClick={toggleLoop}
          title={
            loopEnabled && loopSectionName
              ? `Looping ${loopSectionName}`
              : 'Loop current section'
          }
          className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-semibold whitespace-nowrap transition-colors ${
            loopEnabled
              ? 'border-[#468CFF] bg-[#468CFF]/18 text-[#8FB9FF]'
              : 'border-[#30354C] bg-[#22263A] text-[#E4E8F5] hover:border-[#4A5273] hover:bg-[#292E46]'
          }`}
        >
          <Repeat className="h-3.5 w-3.5" />
          <span>Loop</span>
        </button>

        <button
          type="button"
          onClick={toggleSlowMode}
          title="Slow practice (preserves pitch)"
          className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-semibold whitespace-nowrap transition-colors ${
            slowMode
              ? 'border-[#FFB43C] bg-[#FFB43C]/16 text-[#FFB43C]'
              : 'border-[#30354C] bg-[#22263A] text-[#E4E8F5] hover:border-[#4A5273] hover:bg-[#292E46]'
          }`}
        >
          <Turtle className="h-3.5 w-3.5" />
          <span>Slow</span>
        </button>

        <button
          type="button"
          onClick={toggleVocalsDrumsMode}
          title="Hear only the singers & drums (remove original instruments)"
          className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-semibold whitespace-nowrap transition-colors ${
            settings.audioMixMode === 'vocals_drums'
              ? 'border-[#4BD49A] bg-[#4BD49A]/18 text-[#4BD49A]'
              : 'border-[#30354C] bg-[#22263A] text-[#E4E8F5] hover:border-[#4A5273] hover:bg-[#292E46]'
          }`}
        >
          <Drum className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Drums + Vox</span>
        </button>

        <button
          type="button"
          onClick={toggleRecording}
          title={isRecording ? 'Stop recording and evaluate' : 'Record practice session'}
          className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-semibold whitespace-nowrap transition-colors ${
            isRecording
              ? 'border-red-500 bg-red-500/20 text-red-200'
              : 'border-[#30354C] bg-[#22263A] text-[#E4E8F5] hover:border-[#4A5273] hover:bg-[#292E46]'
          }`}
        >
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isRecording ? 'animate-pulse bg-red-400' : 'bg-[#FF3B3B]'
            }`}
          />
          <span>{isRecording ? formatTime(recordingDurationSec) : 'Rec'}</span>
        </button>
      </div>
    </div>
  );
}
