import React from 'react';
import { StudioProvider, useStudio } from '@/src/context/StudioContext';
import { TopBar } from '@/src/components/TopBar';
import { LibraryPanel } from '@/src/components/LibraryPanel';
import { LearningStage } from '@/src/components/LearningStage';
import { SettingsPanel } from '@/src/components/SettingsPanel';
import { BottomStatusBar } from '@/src/components/BottomStatusBar';
import { ChordEditorModal } from '@/src/components/ChordEditorModal';
import { StudioModals } from '@/src/components/StudioModals';
import { ToastContainer } from '@/src/components/ToastContainer';

function BottomBarSlot() {
  const { activeSong } = useStudio();
  if (!activeSong || activeSong.stage === 'done') return null;
  return (
    <div className="shrink-0 px-2.5 pb-2.5 lg:px-3 lg:pb-3">
      <BottomStatusBar />
    </div>
  );
}

function StudioShell() {
  const {
    mobileLibraryOpen,
    setMobileLibraryOpen,
    mobileSettingsOpen,
    setMobileSettingsOpen,
  } = useStudio();

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#10121C] text-[#F7F8FC] lg:h-screen lg:overflow-hidden">
      <TopBar />

      {/* Main Three-Column Workspace */}
      <main className="flex min-h-0 flex-1 flex-col gap-2.5 p-2.5 lg:flex-row lg:p-3">
        {/* Desktop Left Library Panel */}
        <div className="hidden lg:flex lg:min-h-0">
          <LibraryPanel />
        </div>

        {/* Central Piano Learning Stage */}
        <div className="flex min-h-0 min-w-0 flex-1">
          <LearningStage />
        </div>

        {/* Desktop Right Settings & Export Panel */}
        <div className="hidden lg:flex lg:min-h-0">
          <SettingsPanel />
        </div>
      </main>

      {/* Active upload/processing strip — vanishes automatically once song finishes */}
      <BottomBarSlot />

      {/* Mobile / Tablet Library Bottom Sheet */}
      {mobileLibraryOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/65 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileLibraryOpen(false)}
        >
          <div
            className="max-h-[82vh] w-full overflow-y-auto rounded-t-2xl bg-[#181B2A] p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <LibraryPanel onCloseMobile={() => setMobileLibraryOpen(false)} />
          </div>
        </div>
      )}

      {/* Mobile / Tablet Settings Bottom Sheet */}
      {mobileSettingsOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end bg-black/65 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileSettingsOpen(false)}
        >
          <div
            className="max-h-[84vh] w-full overflow-y-auto rounded-t-2xl bg-[#181B2A] p-2"
            onClick={(e) => e.stopPropagation()}
          >
            <SettingsPanel onCloseMobile={() => setMobileSettingsOpen(false)} />
          </div>
        </div>
      )}

      <ChordEditorModal />
      <StudioModals />
      <ToastContainer />
    </div>
  );
}

export default function App() {
  return (
    <StudioProvider>
      <StudioShell />
    </StudioProvider>
  );
}
