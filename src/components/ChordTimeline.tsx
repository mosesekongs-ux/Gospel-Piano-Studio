import React, { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Edit3 } from 'lucide-react';
import { useStudio } from '@/src/context/StudioContext';
import { computeChordVoicing } from '@/src/utils/musicTheory';

export function ChordTimeline() {
  const {
    activeSong,
    activeChordIndex,
    settings,
    jumpToChord,
    openChordEditor,
  } = useStudio();

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const longPressTimerRef = useRef<number | null>(null);

  // Smoothly keep the currently playing chord centered in view
  useEffect(() => {
    const el = cardRefs.current.get(activeChordIndex);
    if (el && scrollRef.current) {
      el.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [activeChordIndex]);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  if (!activeSong || activeSong.chords.length === 0) {
    return (
      <div className="flex h-[74px] items-center justify-center rounded-2xl border border-dashed border-[#30354C] bg-[#181B2A]/60 px-4 text-xs text-[#929BB5]">
        Chord timeline will appear after audio analysis finishes.
      </div>
    );
  }

  return (
    <div className="relative flex w-full items-center gap-1.5">
      <button
        type="button"
        onClick={() => scrollByAmount(-260)}
        aria-label="Scroll chords left"
        className="inline-flex h-[68px] w-7 shrink-0 items-center justify-center rounded-xl border border-[#282D42] bg-[#181B2A] text-[#929BB5] transition-colors hover:bg-[#22263A] hover:text-[#F7F8FC]"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>

      <div
        ref={scrollRef}
        className="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto px-1 py-1"
      >
        {activeSong.chords.map((chord, idx) => {
          const voicing = computeChordVoicing(
            chord,
            settings.targetKey,
            settings.chordComplexity,
            settings.playingStyle
          );
          const isActive = idx === activeChordIndex;
          const isLowConfidence = chord.confidence < 0.72 && !chord.manuallyEdited;

          return (
            <button
              key={chord.id}
              ref={(node) => {
                if (node) cardRefs.current.set(idx, node);
                else cardRefs.current.delete(idx);
              }}
              type="button"
              onClick={() => jumpToChord(idx)}
              onContextMenu={(e) => {
                e.preventDefault();
                openChordEditor(chord);
              }}
              onTouchStart={() => {
                longPressTimerRef.current = window.setTimeout(() => {
                  openChordEditor(chord);
                }, 520);
              }}
              onTouchEnd={() => {
                if (longPressTimerRef.current) {
                  clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              onTouchMove={() => {
                if (longPressTimerRef.current) {
                  clearTimeout(longPressTimerRef.current);
                  longPressTimerRef.current = null;
                }
              }}
              title={`${voicing.chordSymbol} (${voicing.qualityLabel}) · ${chord.beats} beats · Right-click to edit`}
              className={`group relative flex shrink-0 flex-col items-center justify-center rounded-xl px-3.5 py-2 text-center transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB43C] ${
                isActive
                  ? 'h-[72px] min-w-[88px] scale-[1.03] border-2 border-[#F7F8FC] bg-[#1F2740] shadow-[0_0_0_3px_rgba(70,140,255,0.28),0_8px_20px_rgba(0,0,0,0.38)]'
                  : isLowConfidence
                    ? 'h-[66px] min-w-[80px] border border-dashed border-[#606A8E] bg-[#181B2A]/90 hover:border-[#929BB5] hover:bg-[#22263A]'
                    : 'h-[66px] min-w-[80px] border border-[#30354C] bg-[#181B2A] hover:border-[#4A5273] hover:bg-[#22263A]'
              }`}
            >
              <span
                className={`font-display text-[17px] leading-tight font-bold whitespace-nowrap ${
                  isActive ? 'text-[#FFFFFF]' : 'text-[#F7F8FC]'
                }`}
              >
                {voicing.chordSymbol}
              </span>
              <span
                className={`mt-0.5 text-[12px] font-semibold leading-none ${
                  isActive ? 'text-[#E1E7F7]' : 'text-[#929BB5]'
                }`}
              >
                {voicing.romanNumeral}
              </span>
              {settings.lyricsOnChords && chord.lyricCue && (
                <span className="mt-1 max-w-[78px] truncate text-[9.5px] leading-none text-[#7E87A3]">
                  {chord.lyricCue}
                </span>
              )}
              {chord.manuallyEdited && (
                <span
                  aria-label="Manually edited"
                  className="absolute top-1 right-1 text-[#FFB43C]"
                >
                  <Edit3 className="h-2.5 w-2.5" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => scrollByAmount(260)}
        aria-label="Scroll chords right"
        className="inline-flex h-[68px] w-7 shrink-0 items-center justify-center rounded-xl border border-[#282D42] bg-[#181B2A] text-[#929BB5] transition-colors hover:bg-[#22263A] hover:text-[#F7F8FC]"
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
