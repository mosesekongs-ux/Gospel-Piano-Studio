import React from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Music,
  Play,
  Settings,
} from 'lucide-react';
import { useStudio } from '@/src/context/StudioContext';
import { exportChordSheet, exportSongToMidi } from '@/src/services/exportService';
import {
  CanonicalKey,
  ChordComplexity,
  PIANO_VOICE_OPTIONS,
  PLAYING_STYLE_OPTIONS,
  PlayingStyle,
  VoiceProfile,
} from '@/src/types/studio';
import { ALL_KEYS, formatSemitoneShift } from '@/src/utils/musicTheory';

function StudioToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 py-0.5 text-[12.5px] font-medium text-[#E4E8F5] select-none">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-[22px] w-[40px] shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB43C] ${
          checked ? 'bg-[#468CFF]' : 'bg-[#2C3147]'
        }`}
      >
        <span
          className={`inline-block h-[16px] w-[16px] transform rounded-full bg-[#F7F8FC] shadow-sm transition-transform ${
            checked ? 'translate-x-[21px]' : 'translate-x-[3px]'
          }`}
        />
      </button>
    </label>
  );
}

export function SettingsPanel({
  onCloseMobile,
}: {
  onCloseMobile?: () => void;
}) {
  const {
    activeSong,
    settings,
    semitoneShift,
    lastPracticeScore,
    savedLessonsCount,
    updateSettings,
    setSongOriginalKey,
    toggleVocalsDrumsMode,
    setActiveModal,
    settingsCollapsed,
    setSettingsCollapsed,
    pushToast,
  } = useStudio();

  if (settingsCollapsed && !onCloseMobile) {
    return (
      <aside className="hidden w-12 shrink-0 flex-col items-center rounded-2xl border border-[#252A40] bg-[#181B2A] py-3 lg:flex">
        <button
          type="button"
          onClick={() => setSettingsCollapsed(false)}
          aria-label="Expand settings panel"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#CBD3E8] hover:bg-[#22263A]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <Settings className="mt-4 h-5 w-5 text-[#F7F8FC]" />
      </aside>
    );
  }

  const handleDownloadMidi = () => {
    if (!activeSong) return;
    exportSongToMidi(activeSong, settings);
    pushToast({
      type: 'success',
      title: 'MIDI file downloaded',
      description: `Transposed to ${settings.targetKey} · ${settings.playingStyle.replace('_', ' ')} voicings.`,
    });
  };

  const handleChordSheet = () => {
    if (!activeSong) return;
    if (settings.practiceSheet) {
      setActiveModal('chord_sheet');
    } else {
      exportChordSheet(activeSong, settings);
      pushToast({
        type: 'success',
        title: 'Chord sheet downloaded',
        description: `Saved in the key of ${settings.targetKey}.`,
      });
    }
  };

  return (
    <aside
      aria-label="Settings and export controls"
      className="studio-scroll flex h-full w-full flex-col justify-between gap-2.5 overflow-y-auto rounded-2xl border border-[#252A40] bg-[#181B2A] p-3.5 shadow-[0_14px_30px_rgba(0,0,0,0.3)] lg:w-[254px] lg:shrink-0 xl:w-[266px]"
    >
      <div className="space-y-3">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="h-5 w-5 text-[#F7F8FC]" />
            <h2 className="font-display text-[17px] font-bold text-[#F7F8FC]">
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onCloseMobile) onCloseMobile();
              else setSettingsCollapsed(true);
            }}
            aria-label="Collapse settings panel"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#929BB5] transition-colors hover:bg-[#22263A] hover:text-[#F7F8FC]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {/* Dropdown Controls */}
        <div className="space-y-2">
          <div className="grid grid-cols-[62px_1fr] items-center gap-2">
            <label htmlFor="target-key-select" className="text-[12.5px] font-medium text-[#CBD3E8]">
              Target
            </label>
            <select
              id="target-key-select"
              value={settings.targetKey}
              onChange={(e) =>
                updateSettings({ targetKey: e.target.value as CanonicalKey })
              }
              className="studio-select h-8 rounded-lg border border-[#323852] bg-[#22263A] pl-2.5 pr-7 text-[12.5px] font-semibold text-[#F7F8FC] focus:border-[#FFB43C] focus:outline-none"
            >
              {ALL_KEYS.map((k) => (
                <option key={k} value={k} className="bg-[#181B2A]">
                  {k === 'F#' ? 'F# (Default)' : k}
                </option>
              ))}
            </select>
          </div>

          {activeSong && (
            <div className="grid grid-cols-[62px_1fr] items-center gap-2">
              <label htmlFor="orig-key-select" className="text-[12px] font-medium text-[#929BB5]">
                From
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  id="orig-key-select"
                  value={activeSong.originalKey}
                  onChange={(e) =>
                    setSongOriginalKey(activeSong.id, e.target.value as CanonicalKey)
                  }
                  className="studio-select h-7 flex-1 rounded-lg border border-[#2C324A] bg-[#1D2133] pl-2 pr-6 text-[11.5px] font-semibold text-[#DCE2F2] focus:border-[#FFB43C] focus:outline-none"
                >
                  {ALL_KEYS.map((k) => (
                    <option key={k} value={k} className="bg-[#181B2A]">
                      {k}
                    </option>
                  ))}
                </select>
                <span className="shrink-0 text-[10.5px] font-bold text-[#FFB43C] tabular-nums">
                  {formatSemitoneShift(semitoneShift)}
                </span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-[62px_1fr] items-center gap-2">
            <label htmlFor="complexity-select" className="text-[12.5px] font-medium text-[#CBD3E8]">
              Chords
            </label>
            <select
              id="complexity-select"
              value={settings.chordComplexity}
              onChange={(e) =>
                updateSettings({
                  chordComplexity: e.target.value as ChordComplexity,
                })
              }
              className="studio-select h-8 rounded-lg border border-[#323852] bg-[#22263A] pl-2.5 pr-7 text-[12.5px] font-semibold text-[#F7F8FC] focus:border-[#FFB43C] focus:outline-none"
            >
              <option value="simple" className="bg-[#181B2A]">Simple</option>
              <option value="intermediate" className="bg-[#181B2A]">Intermediate</option>
              <option value="best" className="bg-[#181B2A]">Best</option>
            </select>
          </div>

          <div className="grid grid-cols-[62px_1fr] items-center gap-2">
            <label htmlFor="style-select" className="text-[12.5px] font-medium text-[#CBD3E8]">
              Style
            </label>
            <select
              id="style-select"
              value={settings.playingStyle}
              onChange={(e) =>
                updateSettings({ playingStyle: e.target.value as PlayingStyle })
              }
              className="studio-select h-8 rounded-lg border border-[#323852] bg-[#22263A] pl-2.5 pr-7 text-[12px] font-semibold text-[#F7F8FC] focus:border-[#FFB43C] focus:outline-none"
            >
              {PLAYING_STYLE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#181B2A]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-[62px_1fr] items-center gap-2">
            <label htmlFor="voice-select" className="text-[12.5px] font-medium text-[#CBD3E8]">
              Voice
            </label>
            <select
              id="voice-select"
              value={settings.voiceProfile}
              onChange={(e) =>
                updateSettings({ voiceProfile: e.target.value as VoiceProfile })
              }
              className="studio-select h-8 rounded-lg border border-[#323852] bg-[#22263A] pl-2.5 pr-7 text-[12px] font-semibold text-[#F7F8FC] focus:border-[#FFB43C] focus:outline-none"
            >
              {PIANO_VOICE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value} className="bg-[#181B2A]">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Independent Audio Mixer (My Piano is 100% separate from original song stems!) */}
        <div className="space-y-2 border-t border-[#262B40] pt-2.5">
          <StudioToggle
            label="Vocals + Drums only"
            checked={settings.audioMixMode === 'vocals_drums'}
            onChange={() => toggleVocalsDrumsMode()}
          />

          <div className="space-y-1.5 rounded-xl border border-[#2B314A] bg-[#141724] p-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold text-[#FFB43C]">My Piano</span>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={settings.pianoVolume}
                onChange={(e) =>
                  updateSettings({ pianoVolume: Number(e.target.value) })
                }
                aria-label="Independent piano volume"
                className="h-1.5 w-24 accent-[#FFB43C]"
              />
              <span className="w-8 text-right text-[10px] font-semibold text-[#FFB43C] tabular-nums">
                {Math.round(settings.pianoVolume * 100)}%
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#CBD3E8]">Singers</span>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={settings.vocalsVolume}
                onChange={(e) =>
                  updateSettings({ vocalsVolume: Number(e.target.value) })
                }
                aria-label="Singers volume"
                className="h-1.5 w-24 accent-[#4BD49A]"
              />
              <span className="w-8 text-right text-[10px] text-[#929BB5] tabular-nums">
                {Math.round(settings.vocalsVolume * 100)}%
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#CBD3E8]">Drums</span>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={settings.drumsVolume}
                onChange={(e) =>
                  updateSettings({ drumsVolume: Number(e.target.value) })
                }
                aria-label="Drums volume"
                className="h-1.5 w-24 accent-[#468CFF]"
              />
              <span className="w-8 text-right text-[10px] text-[#929BB5] tabular-nums">
                {Math.round(settings.drumsVolume * 100)}%
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-[#929BB5]">Music</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.audioMixMode === 'vocals_drums' ? 0 : settings.instrumentsVolume}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  updateSettings({
                    instrumentsVolume: val,
                    audioMixMode: val === 0 ? 'vocals_drums' : 'full',
                  });
                }}
                aria-label="Original song instruments volume"
                className="h-1.5 w-24 accent-[#6F7894]"
              />
              <span className="w-8 text-right text-[10px] text-[#929BB5] tabular-nums">
                {Math.round(
                  (settings.audioMixMode === 'vocals_drums' ? 0 : settings.instrumentsVolume) *
                    100
                )}
                %
              </span>
            </div>

            {activeSong?.hasLocalSeparatedStems && (
              <div className="border-t border-[#23283D] pt-1.5 text-[10px] font-medium text-[#4BD49A]">
                STFT HPSS stems isolated locally
              </div>
            )}
          </div>

          <StudioToggle
            label="Guide piano chords"
            checked={settings.guidePianoEnabled}
            onChange={(v) => updateSettings({ guidePianoEnabled: v })}
          />
          <StudioToggle
            label="Remove backing choir"
            checked={settings.removeBackingChoir}
            onChange={(v) => updateSettings({ removeBackingChoir: v })}
          />
          <StudioToggle
            label="Lyrics on chords"
            checked={settings.lyricsOnChords}
            onChange={(v) => updateSettings({ lyricsOnChords: v })}
          />
          <StudioToggle
            label="Practice sheet"
            checked={settings.practiceSheet}
            onChange={(v) => updateSettings({ practiceSheet: v })}
          />
        </div>

        {/* Export & Practice Actions */}
        <div className="space-y-1.5 pt-1">
          <button
            type="button"
            disabled={!activeSong}
            onClick={() => {
              setActiveModal('video_export');
              onCloseMobile?.();
            }}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#FFB43C] px-3 text-[13.5px] font-extrabold text-[#10121C] shadow-[0_6px_18px_rgba(255,180,60,0.28)] transition-all hover:bg-[#FFC159] active:scale-[0.98] disabled:opacity-45"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Generate Video</span>
          </button>

          <button
            type="button"
            disabled={!activeSong}
            onClick={handleDownloadMidi}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-[#30354C] bg-[#22263A] text-[12.5px] font-semibold text-[#F7F8FC] transition-colors hover:border-[#4A5273] hover:bg-[#2A2F48] disabled:opacity-45"
          >
            <Music className="h-3.5 w-3.5 text-[#CBD3E8]" />
            <span>Download MIDI</span>
          </button>

          <button
            type="button"
            disabled={!activeSong}
            onClick={handleChordSheet}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-[#30354C] bg-[#22263A] text-[12.5px] font-semibold text-[#F7F8FC] transition-colors hover:border-[#4A5273] hover:bg-[#2A2F48] disabled:opacity-45"
          >
            <FileText className="h-3.5 w-3.5 text-[#CBD3E8]" />
            <span>Chord Sheet</span>
          </button>

          <button
            type="button"
            disabled={!activeSong}
            onClick={() => {
              setActiveModal('practice_check');
              onCloseMobile?.();
            }}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-[#30354C] bg-[#22263A] text-[12.5px] font-semibold text-[#F7F8FC] transition-colors hover:border-[#4A5273] hover:bg-[#2A2F48] disabled:opacity-45"
          >
            <Check className="h-3.5 w-3.5 text-[#CBD3E8]" />
            <span>Practice Check</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveModal('my_lessons');
              onCloseMobile?.();
            }}
            className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-[#30354C] bg-[#22263A] text-[12.5px] font-semibold text-[#F7F8FC] transition-colors hover:border-[#4A5273] hover:bg-[#2A2F48]"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#CBD3E8]" />
            <span>My Lessons</span>
          </button>
        </div>
      </div>

      {/* Practice Summary Footer */}
      <div className="border-t border-[#262B40] pt-2.5">
        <div className="grid grid-cols-2 items-center text-center">
          <div className="border-r border-[#2B314A] pr-2">
            <div className="text-[10.5px] font-medium text-[#929BB5]">
              Last Practice Score
            </div>
            <div className="font-display text-[22px] leading-tight font-extrabold text-[#4BD49A] tabular-nums">
              {lastPracticeScore}%
            </div>
          </div>
          <div className="pl-2">
            <div className="text-[10.5px] font-medium text-[#929BB5]">
              Saved Lessons
            </div>
            <div className="font-display text-[22px] leading-tight font-extrabold text-[#F7F8FC] tabular-nums">
              {savedLessonsCount}
            </div>
          </div>
        </div>

        <a
          href="https://moises.ai"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-2 inline-flex w-full items-center justify-center gap-1.5 text-[11.5px] font-medium text-[#5A9BFF] transition-colors hover:text-[#8FB9FF]"
        >
          <ExternalLink className="h-3 w-3" />
          <span className="underline decoration-[#468CFF]/50 underline-offset-2">
            Double-check on Plastic
          </span>
        </a>
      </div>
    </aside>
  );
}
