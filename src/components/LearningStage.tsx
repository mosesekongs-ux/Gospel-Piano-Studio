import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Music, Repeat, Upload } from 'lucide-react';
import { useStudio } from '@/src/context/StudioContext';
import { WorshipBackdrop } from './WorshipBackdrop';
import { PianoKeyboard } from './PianoKeyboard';
import { ChordTimeline } from './ChordTimeline';
import { AudioPlayerBar } from './AudioPlayerBar';

export function LearningStage() {
  const {
    activeSong,
    activeVoicing,
    nextVoicing,
    beatsUntilNext,
    activeLyric,
    activeSection,
    currentBar,
    currentBeatInBar,
    isPlaying,
    loopEnabled,
    loopSectionName,
    settings,
    setLoopSection,
    uploadAudioFiles,
  } = useStudio();

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  if (!activeSong) {
    return (
      <section className="flex min-w-0 flex-1 flex-col items-center justify-center rounded-2xl border border-[#2A2F45] bg-[#181B2A] p-8 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#22263A] text-[#FFB43C]">
          <Music className="h-8 w-8" />
        </div>
        <h2 className="font-display text-2xl font-bold text-[#F7F8FC]">
          Your studio is ready
        </h2>
        <p className="mt-2 max-w-md text-sm text-[#929BB5]">
          Upload a gospel song recording (MP3, WAV, M4A, or FLAC) to detect chords,
          align lyrics, and light up both hands on the interactive piano.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) uploadAudioFiles(e.target.files);
          }}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#FFB43C] px-5 py-2.5 text-sm font-bold text-[#10121C] transition-colors hover:bg-[#FFC159]"
        >
          <Upload className="h-4 w-4" />
          Upload a Gospel Song
        </button>
      </section>
    );
  }

  return (
    <section
      aria-label="Piano learning stage"
      className="flex min-h-0 min-w-0 flex-1 flex-col justify-between gap-2 overflow-hidden rounded-2xl border border-[#252A40] bg-[#141724] p-2.5 shadow-[0_18px_40px_rgba(0,0,0,0.38)] sm:p-3"
    >
      {/* Top Hero Area: Worship Stage Backdrop + Lyrics + Active Chord + Upcoming Chord */}
      <div className="relative flex min-h-[168px] flex-1 flex-col justify-between overflow-hidden rounded-2xl border border-[#2C324B] sm:min-h-[190px]">
        <WorshipBackdrop isPlaying={isPlaying} />

        {/* Quiet Top Stage Strip: Section Selector + Playback State + Beat-Alignment */}
        <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3 text-[12px]">
          <div className="flex items-center gap-2">
            {activeSong.sections.length > 0 ? (
              <select
                value={activeSection}
                onChange={(e) => {
                  const chosen = activeSong.sections.find((s) => s.name === e.target.value);
                  if (chosen) {
                    setLoopSection(loopEnabled ? chosen.name : null);
                  }
                }}
                aria-label="Current song section"
                className="rounded-lg border border-white/15 bg-[#10121C]/55 px-2.5 py-1 text-[11.5px] font-semibold text-[#E8ECF8] backdrop-blur-sm focus:border-[#FFB43C] focus:outline-none"
              >
                {activeSong.sections.map((sec) => (
                  <option key={sec.id} value={sec.name} className="bg-[#181B2A] text-[#F7F8FC]">
                    {sec.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-[11.5px] font-semibold text-[#D6DCED]">
                {activeSection}
              </span>
            )}

            {loopEnabled && loopSectionName && (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#468CFF]/25 px-2 py-0.5 text-[11px] font-semibold text-[#9BC1FF]">
                <Repeat className="h-3 w-3" />
                {loopSectionName}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5 text-[11.5px] font-medium text-[#D6DCED]">
            {/* Live Beat-Grid Indicator (1-2-3-4 synced to detected beatTimes[]) */}
            <div
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#10121C]/55 px-2.5 py-1 backdrop-blur-sm"
              title="Detected beat position inside current bar"
            >
              <span className="text-[10.5px] font-semibold text-[#929BB5] tabular-nums">
                Bar {currentBar}
              </span>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4].map((beat) => {
                  const isCurrent = beat === currentBeatInBar;
                  return (
                    <span
                      key={beat}
                      className={`h-2 w-2 rounded-full transition-transform duration-100 ${
                        isCurrent
                          ? beat === 1
                            ? 'scale-125 bg-[#FFB43C] shadow-[0_0_8px_rgba(255,180,60,0.85)]'
                            : 'scale-115 bg-[#468CFF] shadow-[0_0_8px_rgba(70,140,255,0.85)]'
                          : 'bg-white/20'
                      }`}
                    />
                  );
                })}
              </div>
            </div>

            {settings.audioMixMode === 'vocals_drums' && (
              <span className="hidden items-center gap-1 rounded-md border border-[#4BD49A]/35 bg-[#4BD49A]/15 px-2 py-0.5 text-[10.5px] font-semibold text-[#4BD49A] sm:inline-flex">
                Vocals + Drums
              </span>
            )}

            <span className="hidden text-[#CBD3E8] md:inline tabular-nums">
              {activeSong.bpm} BPM
            </span>
            <span className="hidden capitalize text-[#FFB43C] lg:inline">
              {settings.playingStyle.replace('_', ' ')}
            </span>
          </div>
        </div>

        {/* Center Lyric & Active/Next Chord Display */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 pb-5 pt-2">
          <AnimatePresence mode="wait">
            <motion.h1
              key={activeLyric}
              initial={{ opacity: 0.4, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0.3, y: -4 }}
              transition={{ duration: 0.22 }}
              className="font-display max-w-3xl text-center text-[clamp(1.65rem,3.3vw,2.95rem)] leading-[1.12] font-bold tracking-tight text-[#F7F8FC] drop-shadow-[0_4px_18px_rgba(0,0,0,0.65)] [text-wrap:balance]"
            >
              {activeLyric}
            </motion.h1>
          </AnimatePresence>

          {/* Active Chord Box + Divider + Next Chord Countdown */}
          {activeVoicing ? (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-5 sm:mt-5 sm:gap-8">
              {/* Current Active Chord (Unmistakable White Outline) */}
              <motion.div
                key={`${activeVoicing.chordSymbol}-${activeVoicing.numberLabel}`}
                initial={{ scale: 0.96, opacity: 0.7 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.18 }}
                className="flex min-w-[158px] flex-col items-center justify-center rounded-2xl border-[2.5px] border-[#F7F8FC] bg-[#10121C]/62 px-7 py-3 shadow-[0_12px_30px_rgba(0,0,0,0.45),0_0_24px_rgba(255,255,255,0.12)] backdrop-blur-sm sm:min-w-[186px] sm:py-3.5"
              >
                <div className="font-display text-[44px] leading-none font-extrabold tracking-tight text-[#FFFFFF] sm:text-[52px]">
                  {activeVoicing.chordSymbol}
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[14px] font-semibold text-[#D6DCED]">
                  <span className="text-[18px] font-bold text-[#F7F8FC]">
                    {activeVoicing.romanNumeral}
                  </span>
                  <span className="text-[#929BB5]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[12.5px] text-[#CBD3E8]">
                    {activeVoicing.numberLabel} {activeVoicing.qualityLabel}
                  </span>
                </div>
              </motion.div>

              <span className="hidden h-20 w-px bg-white/30 sm:block" aria-hidden="true" />

              {/* Upcoming Chord Countdown */}
              <div className="min-w-[150px] text-center sm:text-left">
                <div className="font-display text-[24px] leading-tight font-bold text-[#F7F8FC] drop-shadow-[0_2px_10px_rgba(0,0,0,0.55)] sm:text-[28px]">
                  {nextVoicing ? (
                    <>
                      Next:{' '}
                      <span className="text-[#CBD3E8] font-semibold text-[21px] sm:text-[23px]">
                        {nextVoicing.numberLabel} ·
                      </span>{' '}
                      {nextVoicing.chordSymbol}
                    </>
                  ) : (
                    'Final Chord'
                  )}
                </div>
                <div className="mt-1 font-display text-[20px] font-semibold text-[#E8ECF8] sm:text-[23px] tabular-nums">
                  {nextVoicing ? (
                    <>
                      in{' '}
                      <span className="font-extrabold text-[#FFB43C]">
                        {beatsUntilNext}
                      </span>{' '}
                      {beatsUntilNext === 1 ? 'beat' : 'beats'}
                    </>
                  ) : (
                    <span className="text-[16px] text-[#CBD3E8]">Hold gently to end</span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-6 rounded-xl border border-white/15 bg-[#10121C]/65 px-5 py-3 text-sm text-[#CBD3E8] backdrop-blur-sm">
              {activeSong.stage === 'failed'
                ? 'Processing failed — click Retry in the Library panel.'
                : `Analyzing recording (${activeSong.progress}%)...`}
            </div>
          )}
        </div>
      </div>

      {/* Interactive Dual-Hand Piano Keyboard */}
      <PianoKeyboard />

      {/* Horizontal Beat-First Chord Progression Timeline */}
      <ChordTimeline />

      {/* Floating Playback Controls */}
      <AudioPlayerBar />
    </section>
  );
}
