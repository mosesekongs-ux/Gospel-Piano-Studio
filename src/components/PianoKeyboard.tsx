import React, { useEffect, useMemo, useRef } from 'react';
import { useStudio } from '@/src/context/StudioContext';
import {
  COMPUTER_KEY_TO_MIDI,
  isBlackKey,
  KEYBOARD_END_MIDI,
  KEYBOARD_START_MIDI,
  midiToNoteName,
} from '@/src/utils/musicTheory';

export function PianoKeyboard() {
  const {
    activeVoicing,
    pressedMidiNotes,
    settings,
    noteOn,
    noteOff,
  } = useStudio();

  const activePointerNotesRef = useRef<Map<number, number>>(new Map());

  const { whiteKeys, blackKeyMap } = useMemo(() => {
    const whites: number[] = [];
    const blacks = new Map<number, number>(); // whiteMidi -> blackMidi immediately to its right
    for (let m = KEYBOARD_START_MIDI; m <= KEYBOARD_END_MIDI; m++) {
      if (!isBlackKey(m)) {
        whites.push(m);
        if (m + 1 <= KEYBOARD_END_MIDI && isBlackKey(m + 1)) {
          blacks.set(m, m + 1);
        }
      }
    }
    return { whiteKeys: whites, blackKeyMap: blacks };
  }, []);

  const leftHandSet = useMemo(
    () => new Set(activeVoicing?.leftHandMidi ?? []),
    [activeVoicing]
  );
  const rightHandSet = useMemo(
    () => new Set(activeVoicing?.rightHandMidi ?? []),
    [activeVoicing]
  );
  const pressedSet = useMemo(() => new Set(pressedMidiNotes), [pressedMidiNotes]);

  // Computer keyboard playing (live practice input)
  useEffect(() => {
    const heldKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const midi = COMPUTER_KEY_TO_MIDI[key];
      if (midi !== undefined && !heldKeys.has(key)) {
        heldKeys.add(key);
        noteOn(midi, true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const midi = COMPUTER_KEY_TO_MIDI[key];
      if (midi !== undefined) {
        heldKeys.delete(key);
        noteOff(midi);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [noteOn, noteOff]);

  const handlePointerDown = (midi: number, e: React.PointerEvent) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    activePointerNotesRef.current.set(e.pointerId, midi);
    noteOn(midi, true);
  };

  const handlePointerUp = (midi: number, e: React.PointerEvent) => {
    e.stopPropagation();
    activePointerNotesRef.current.delete(e.pointerId);
    noteOff(midi);
  };

  // Deduplicated note badges shown cleanly below the keyboard, aligned roughly under key position
  const whiteKeyWidthPct = 100 / whiteKeys.length;

  const noteMarkers = useMemo(() => {
    if (!activeVoicing || !settings.showNoteLabels) return [];

    const resolveKeyCenterPct = (midi: number): number => {
      const wIdx = whiteKeys.indexOf(midi);
      if (wIdx !== -1) {
        return (wIdx + 0.5) * whiteKeyWidthPct;
      }
      const prevWhite = whiteKeys.indexOf(midi - 1);
      if (prevWhite !== -1) {
        return (prevWhite + 1.0) * whiteKeyWidthPct;
      }
      return 50;
    };

    const items: Array<{ midi: number; label: string; hand: 'left' | 'right'; leftPct: number }> = [];
    const seen = new Set<string>();

    activeVoicing.leftHandMidi.forEach((m) => {
      const label = midiToNoteName(m, settings.targetKey);
      const key = `L-${m}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({ midi: m, label, hand: 'left', leftPct: resolveKeyCenterPct(m) });
      }
    });
    activeVoicing.rightHandMidi.forEach((m) => {
      const label = midiToNoteName(m, settings.targetKey);
      const key = `R-${m}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push({ midi: m, label, hand: 'right', leftPct: resolveKeyCenterPct(m) });
      }
    });
    return items;
  }, [activeVoicing, settings.showNoteLabels, settings.targetKey, whiteKeys, whiteKeyWidthPct]);

  return (
    <div className="w-full select-none">
      {/* Piano Keybed */}
      <div className="relative mx-auto h-[142px] w-full overflow-hidden rounded-b-[10px] border-t-2 border-[#0A0C14] bg-[#0B0E17] shadow-[0_14px_32px_rgba(0,0,0,0.45)] sm:h-[156px] lg:h-[168px]">
        <div className="relative flex h-full w-full">
          {whiteKeys.map((midi) => {
            const isLH = leftHandSet.has(midi);
            const isRH = rightHandSet.has(midi);
            const isPressed = pressedSet.has(midi);
            const blackMidi = blackKeyMap.get(midi);

            let whiteSurface =
              'bg-gradient-to-b from-[#EDEFF5] via-[#FAFBFD] to-[#E6E9F2] hover:from-[#F5F7FC] hover:to-[#EDF0F7]';
            if (isLH) {
              whiteSurface =
                'bg-gradient-to-b from-[#7BB1FF] via-[#468CFF] to-[#2B68E0] shadow-[inset_0_-6px_14px_rgba(12,42,120,0.35),0_0_22px_rgba(70,140,255,0.45)]';
            } else if (isRH) {
              whiteSurface =
                'bg-gradient-to-b from-[#FFB15C] via-[#FF8C28] to-[#DB6808] shadow-[inset_0_-6px_14px_rgba(130,52,0,0.35),0_0_22px_rgba(255,140,40,0.45)]';
            } else if (isPressed) {
              whiteSurface = 'bg-gradient-to-b from-[#CFD6E8] to-[#BAC4DC]';
            }

            return (
              <div
                key={midi}
                className="relative h-full flex-1"
                style={{ minWidth: 0 }}
              >
                <button
                  type="button"
                  aria-label={`Piano key ${midiToNoteName(midi, settings.targetKey)}`}
                  onPointerDown={(e) => handlePointerDown(midi, e)}
                  onPointerUp={(e) => handlePointerUp(midi, e)}
                  onPointerLeave={(e) => {
                    if (activePointerNotesRef.current.has(e.pointerId)) {
                      handlePointerUp(midi, e);
                    }
                  }}
                  onPointerCancel={(e) => handlePointerUp(midi, e)}
                  className={`relative flex h-full w-full items-end justify-center rounded-b-[5px] border-r border-[#1A1D2B]/80 pb-2 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB43C] ${whiteSurface} ${
                    isPressed ? 'translate-y-[2px]' : ''
                  }`}
                >
                  {(isLH || isRH) && (
                    <span className="hidden text-[10px] font-bold text-white drop-shadow-sm sm:inline">
                      {midiToNoteName(midi, settings.targetKey)}
                    </span>
                  )}
                </button>

                {/* Black key rendered astride the right border */}
                {blackMidi !== undefined && (() => {
                  const bLH = leftHandSet.has(blackMidi);
                  const bRH = rightHandSet.has(blackMidi);
                  const bPressed = pressedSet.has(blackMidi);

                  let blackSurface =
                    'bg-gradient-to-b from-[#2A2F42] via-[#131622] to-[#080A10] hover:from-[#363C54]';
                  if (bLH) {
                    blackSurface =
                      'bg-gradient-to-b from-[#79B0FF] via-[#468CFF] to-[#1D56C8] shadow-[0_6px_18px_rgba(70,140,255,0.55),inset_0_1px_0_rgba(255,255,255,0.4)]';
                  } else if (bRH) {
                    blackSurface =
                      'bg-gradient-to-b from-[#FFB464] via-[#FF8C28] to-[#C85A00] shadow-[0_6px_18px_rgba(255,140,40,0.55),inset_0_1px_0_rgba(255,255,255,0.4)]';
                  } else if (bPressed) {
                    blackSurface = 'bg-gradient-to-b from-[#3A4159] to-[#1A1E2C]';
                  }

                  return (
                    <button
                      type="button"
                      aria-label={`Piano key ${midiToNoteName(blackMidi, settings.targetKey)}`}
                      onPointerDown={(e) => handlePointerDown(blackMidi, e)}
                      onPointerUp={(e) => handlePointerUp(blackMidi, e)}
                      onPointerLeave={(e) => {
                        if (activePointerNotesRef.current.has(e.pointerId)) {
                          handlePointerUp(blackMidi, e);
                        }
                      }}
                      onPointerCancel={(e) => handlePointerUp(blackMidi, e)}
                      className={`absolute top-0 right-[-32%] z-20 flex h-[60%] w-[64%] items-end justify-center rounded-b-[4px] border border-[#080A12] pb-1.5 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB43C] ${blackSurface} ${
                        bPressed ? 'translate-y-[2px]' : ''
                      }`}
                    >
                      {(bLH || bRH) && (
                        <span className="hidden text-[9px] font-bold leading-none text-white sm:inline">
                          {midiToNoteName(blackMidi, settings.targetKey)}
                        </span>
                      )}
                    </button>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </div>

      {/* Note guidance chips directly beneath illuminated keys */}
      <div className="relative mt-2 h-[22px] w-full">
        {noteMarkers.map((m) => (
          <span
            key={`${m.hand}-${m.midi}`}
            style={{ left: `${m.leftPct}%` }}
            className={`absolute top-0 -translate-x-1/2 rounded-[5px] px-1.5 py-0.5 text-[10.5px] font-bold leading-none text-white shadow-sm transition-all duration-200 ${
              m.hand === 'left'
                ? 'bg-[#468CFF] shadow-[0_0_10px_rgba(70,140,255,0.45)]'
                : 'bg-[#FF8C28] shadow-[0_0_10px_rgba(255,140,40,0.45)]'
            }`}
          >
            {m.label}
          </span>
        ))}
      </div>

      {/* Hand Identification Legend */}
      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[11.5px] text-[#B8C0D6]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#468CFF]" aria-hidden="true" />
          <span>Blue = left hand</span>
          {activeVoicing && (
            <span className="hidden text-[#929BB5] sm:inline">
              ({activeVoicing.leftHandNotes.join(', ')})
            </span>
          )}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#FF8C28]" aria-hidden="true" />
          <span>Orange = right hand</span>
          {activeVoicing && (
            <span className="hidden text-[#929BB5] sm:inline">
              ({activeVoicing.rightHandNotes.join(', ')})
            </span>
          )}
        </span>
      </div>
    </div>
  );
}
