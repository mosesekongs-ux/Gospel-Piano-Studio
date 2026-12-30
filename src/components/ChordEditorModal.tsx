import React, { useEffect, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import { useStudio } from '@/src/context/StudioContext';
import { audioEngine } from '@/src/services/audioEngine';
import { ChordQuality } from '@/src/types/studio';
import {
  CHORD_QUALITIES,
  computeChordVoicing,
  getNoteNamesForKey,
  semitoneOffsetToDegree,
} from '@/src/utils/musicTheory';

export function ChordEditorModal() {
  const { editingChord, settings, closeChordEditor, saveChordEdit } = useStudio();

  const [rootOffset, setRootOffset] = useState(0);
  const [quality, setQuality] = useState<ChordQuality>('maj');
  const [bassOffset, setBassOffset] = useState<string>('none');
  const [beats, setBeats] = useState(4);
  const [lyricCue, setLyricCue] = useState('');

  useEffect(() => {
    if (!editingChord) return;
    setRootOffset(editingChord.rootSemitoneOffset);
    setQuality(editingChord.quality);
    setBassOffset(
      editingChord.bassSemitoneOffset !== undefined
        ? String(editingChord.bassSemitoneOffset)
        : 'none'
    );
    setBeats(editingChord.beats);
    setLyricCue(editingChord.lyricCue ?? '');
  }, [editingChord]);

  if (!editingChord) return null;

  const noteNames = getNoteNamesForKey(settings.targetKey);
  const keyRootIdx = noteNames.indexOf(settings.targetKey);
  const getDisplayedName = (offset: number) =>
    noteNames[(Math.max(0, keyRootIdx) + offset) % 12];

  const previewChord = {
    ...editingChord,
    rootSemitoneOffset: rootOffset,
    degree: semitoneOffsetToDegree(rootOffset),
    quality,
    bassSemitoneOffset: bassOffset === 'none' ? undefined : Number(bassOffset),
    beats,
    lyricCue,
  };

  const previewVoicing = computeChordVoicing(
    previewChord,
    settings.targetKey,
    settings.chordComplexity,
    settings.playingStyle
  );

  const handlePreview = () => {
    audioEngine.playChord(
      previewVoicing.leftHandMidi,
      previewVoicing.rightHandMidi,
      1.8,
      settings.playingStyle
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Edit chord"
      onClick={closeChordEditor}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#30354C] bg-[#181B2A] p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[#F7F8FC]">
              Edit Chord
            </h2>
            <p className="text-xs text-[#929BB5]">
              {editingChord.section} · Beat-first correction in key of {settings.targetKey}
            </p>
          </div>
          <button
            type="button"
            onClick={closeChordEditor}
            aria-label="Close chord editor"
            className="rounded-lg p-1.5 text-[#929BB5] hover:bg-[#22263A] hover:text-[#F7F8FC]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Preview Box */}
        <div className="mb-4 flex items-center justify-between rounded-xl border border-[#30354C] bg-[#10121C] px-4 py-3">
          <div>
            <div className="font-display text-2xl font-extrabold text-[#F7F8FC]">
              {previewVoicing.chordSymbol}
            </div>
            <div className="text-xs text-[#929BB5]">
              {previewVoicing.romanNumeral} ({previewVoicing.qualityLabel}) · LH:{' '}
              <span className="text-[#468CFF]">
                {previewVoicing.leftHandNotes.join('-')}
              </span>{' '}
              · RH:{' '}
              <span className="text-[#FF8C28]">
                {previewVoicing.rightHandNotes.join('-')}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handlePreview}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#22263A] text-[#FFB43C] hover:bg-[#2C314A]"
            title="Hear chord voicing"
          >
            <Volume2 className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#CBD3E8]">
              Root Note
            </label>
            <select
              value={rootOffset}
              onChange={(e) => setRootOffset(Number(e.target.value))}
              className="studio-select h-9 w-full rounded-lg border border-[#30354C] bg-[#22263A] pl-3 pr-8 text-sm font-semibold text-[#F7F8FC] focus:border-[#FFB43C] focus:outline-none"
            >
              {Array.from({ length: 12 }).map((_, offset) => (
                <option key={offset} value={offset} className="bg-[#181B2A]">
                  {getDisplayedName(offset)} (deg {semitoneOffsetToDegree(offset)})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#CBD3E8]">
              Quality
            </label>
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value as ChordQuality)}
              className="studio-select h-9 w-full rounded-lg border border-[#30354C] bg-[#22263A] pl-3 pr-8 text-sm font-semibold text-[#F7F8FC] focus:border-[#FFB43C] focus:outline-none"
            >
              {CHORD_QUALITIES.map((q) => (
                <option key={q.value} value={q.value} className="bg-[#181B2A]">
                  {q.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#CBD3E8]">
              Slash Bass
            </label>
            <select
              value={bassOffset}
              onChange={(e) => setBassOffset(e.target.value)}
              className="studio-select h-9 w-full rounded-lg border border-[#30354C] bg-[#22263A] pl-3 pr-8 text-sm font-semibold text-[#F7F8FC] focus:border-[#FFB43C] focus:outline-none"
            >
              <option value="none" className="bg-[#181B2A]">Root position</option>
              {Array.from({ length: 12 }).map((_, offset) => (
                <option key={offset} value={String(offset)} className="bg-[#181B2A]">
                  / {getDisplayedName(offset)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#CBD3E8]">
              Duration (beats)
            </label>
            <input
              type="number"
              min={1}
              max={16}
              value={beats}
              onChange={(e) => setBeats(Math.max(1, Math.min(16, Number(e.target.value) || 4)))}
              className="h-9 w-full rounded-lg border border-[#30354C] bg-[#22263A] px-3 text-sm font-semibold text-[#F7F8FC] focus:border-[#FFB43C] focus:outline-none tabular-nums"
            />
          </div>
        </div>

        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-[#CBD3E8]">
            Lyric cue
          </label>
          <input
            type="text"
            value={lyricCue}
            onChange={(e) => setLyricCue(e.target.value)}
            placeholder="Optional lyric phrase aligned to this chord"
            className="h-9 w-full rounded-lg border border-[#30354C] bg-[#22263A] px-3 text-sm text-[#F7F8FC] placeholder:text-[#6F7894] focus:border-[#FFB43C] focus:outline-none"
          />
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={closeChordEditor}
            className="rounded-xl border border-[#30354C] bg-[#22263A] px-4 py-2 text-xs font-semibold text-[#E2E7F5] hover:bg-[#2B3049]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => saveChordEdit(previewChord)}
            className="rounded-xl bg-[#FFB43C] px-4 py-2 text-xs font-bold text-[#10121C] hover:bg-[#FFC159]"
          >
            Save Correction
          </button>
        </div>
      </div>
    </div>
  );
}
