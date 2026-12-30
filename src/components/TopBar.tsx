import React from 'react';
import {
  FolderOpen,
  HelpCircle,
  Music,
  Settings,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useStudio } from '@/src/context/StudioContext';
import { formatSemitoneShift } from '@/src/utils/musicTheory';

export function TopBar() {
  const {
    activeSong,
    settings,
    effectiveBpm,
    semitoneShift,
    slowMode,
    setActiveModal,
    setMobileLibraryOpen,
    setMobileSettingsOpen,
    setSettingsCollapsed,
    settingsCollapsed,
    updateSettings,
  } = useStudio();

  const isProcessing =
    activeSong &&
    activeSong.stage !== 'done' &&
    activeSong.stage !== 'failed';

  const statusTone =
    activeSong?.stage === 'failed'
      ? {
          bg: 'bg-red-500/15 border-red-500/35 text-red-300',
          dot: 'bg-red-400',
          label: 'Failed',
        }
      : isProcessing
        ? {
            bg: 'bg-[#468CFF]/15 border-[#468CFF]/35 text-[#8FB9FF]',
            dot: 'bg-[#468CFF] animate-pulse',
            label: `${activeSong.progress}%`,
          }
        : {
            bg: 'bg-[#4BD49A]/16 border-[#4BD49A]/35 text-[#4BD49A]',
            dot: 'bg-[#4BD49A]',
            label: 'Ready',
          };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[#25293D] bg-[#10121C]/95 px-3 backdrop-blur-md lg:px-5">
      {/* Left: Brand Lockup */}
      <div className="flex min-w-0 items-center gap-2.5 lg:gap-4">
        <button
          type="button"
          onClick={() => setMobileLibraryOpen(true)}
          aria-label="Open library"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#30354C] bg-[#181B2A] text-[#F7F8FC] transition-colors hover:bg-[#22263A] lg:hidden"
        >
          <FolderOpen className="h-4 w-4 text-[#FFB43C]" />
        </button>

        <div className="flex shrink-0 items-center gap-2.5 whitespace-nowrap">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FFB43C]/12 ring-1 ring-[#FFB43C]/25">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-[#FFB43C]"
            >
              <path
                d="M9 18V6l11-2v12"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="6.5" cy="18" r="2.75" fill="currentColor" />
              <circle cx="17.5" cy="16" r="2.75" fill="currentColor" />
            </svg>
          </div>
          <span className="font-display text-[17px] font-bold tracking-tight text-[#F7F8FC] sm:text-[19px]">
            Gospel Piano <span className="text-[#FFB43C]">Studio</span>
          </span>
        </div>

        <span className="hidden h-7 w-px bg-[#2A2F46] lg:block" aria-hidden="true" />

        {/* Current Song Metadata (Desktop & Tablet) */}
        {activeSong && (
          <div className="hidden min-w-0 items-center gap-3.5 md:flex">
            <div className="flex min-w-0 items-center gap-2.5">
              <Music className="h-4 w-4 shrink-0 text-[#929BB5]" aria-hidden="true" />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[13.5px] font-semibold text-[#F7F8FC] lg:max-w-[200px]">
                  {activeSong.title}
                </div>
                <div className="truncate text-[11.5px] text-[#929BB5] lg:max-w-[200px]">
                  {activeSong.artist}
                </div>
              </div>
            </div>

            <span className="hidden h-6 w-px bg-[#2A2F46] xl:block" aria-hidden="true" />

            <div className="hidden items-center gap-3 whitespace-nowrap text-[13px] font-semibold text-[#F7F8FC] tabular-nums lg:flex">
              <span>
                {activeSong.originalKey}{' '}
                <span className="mx-0.5 text-[#FFB43C]">→</span>{' '}
                {settings.targetKey}
                {semitoneShift !== 0 && (
                  <span className="ml-1.5 text-[11px] font-medium text-[#FFB43C]">
                    ({formatSemitoneShift(semitoneShift)})
                  </span>
                )}
              </span>
              <span className="h-5 w-px bg-[#2A2F46]" aria-hidden="true" />
              <span className={slowMode ? 'text-[#FFB43C]' : 'text-[#F7F8FC]'}>
                {effectiveBpm} BPM
              </span>
            </div>

            <div
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold whitespace-nowrap lg:inline-flex ${statusTone.bg}`}
            >
              <span className={`h-2 w-2 rounded-full ${statusTone.dot}`} />
              {statusTone.label}
            </div>
          </div>
        )}
      </div>

      {/* Right: Quiet Actions */}
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
          title={settings.soundEnabled ? 'Mute piano audio' : 'Unmute piano audio'}
          aria-label={settings.soundEnabled ? 'Mute piano audio' : 'Unmute piano audio'}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#929BB5] transition-colors hover:bg-[#181B2A] hover:text-[#F7F8FC]"
        >
          {settings.soundEnabled ? (
            <Volume2 className="h-[18px] w-[18px]" />
          ) : (
            <VolumeX className="h-[18px] w-[18px] text-[#FF8C28]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('help')}
          title="Keyboard shortcuts & help"
          aria-label="Help and shortcuts"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#929BB5] transition-colors hover:bg-[#181B2A] hover:text-[#F7F8FC]"
        >
          <HelpCircle className="h-[18px] w-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => {
            if (window.innerWidth < 1024) {
              setMobileSettingsOpen(true);
            } else {
              setSettingsCollapsed(!settingsCollapsed);
            }
          }}
          title="Studio settings"
          aria-label="Open settings"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#929BB5] transition-colors hover:bg-[#181B2A] hover:text-[#F7F8FC]"
        >
          <Settings className="h-[18px] w-[18px]" />
        </button>
      </div>
    </header>
  );
}
