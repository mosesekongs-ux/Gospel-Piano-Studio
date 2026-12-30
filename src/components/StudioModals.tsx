import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Film,
  Keyboard,
  Mic,
  Play,
  Printer,
  Square,
  X,
} from 'lucide-react';
import { useStudio } from '@/src/context/StudioContext';
import { PIPELINE_TECHNOLOGIES } from '@/src/data/sampleSongs';
import {
  buildChordSheetText,
  exportChordSheet,
  generatePlayAlongVideo,
} from '@/src/services/exportService';
import { PracticeSession } from '@/src/types/studio';
import { formatTimeShort } from '@/src/utils/musicTheory';

export function StudioModals() {
  const {
    activeModal,
    setActiveModal,
    activeSong,
    settings,
    songs,
    practiceHistory,
    savedLessonsCount,
    isRecording,
    recordingNoteHits,
    lastRecordingUrl,
    micPermissionStatus,
    toggleRecording,
    stopRecordingAndEvaluate,
    savePracticeSession,
    markSongCompleted,
    selectSong,
    pushToast,
  } = useStudio();

  // Video export local state
  const [exporting, setExporting] = useState(false);
  const [exportPct, setExportPct] = useState(0);
  const [exportStatus, setExportStatus] = useState('');
  const [videoDurationChoice, setVideoDurationChoice] = useState(14);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [exportedFilename, setExportedFilename] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);

  // Practice evaluation local state
  const [latestEvaluation, setLatestEvaluation] = useState<PracticeSession | null>(null);

  useEffect(() => {
    if (activeModal === 'practice_check' && !isRecording && recordingNoteHits.length > 0) {
      setLatestEvaluation(stopRecordingAndEvaluate());
    }
    if (activeModal !== 'video_export' && exportedVideoUrl) {
      // Keep URL usable until modal re-opens cleanly
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeModal]);

  if (!activeModal) return null;

  const closeModal = () => {
    if (exporting) return;
    setActiveModal(null);
    setExportError(null);
  };

  const handleStartVideoExport = async () => {
    if (!activeSong) return;
    setExporting(true);
    setExportError(null);
    setExportPct(0);
    setExportStatus('Preparing 16:9 canvas encoder...');
    if (exportedVideoUrl) {
      URL.revokeObjectURL(exportedVideoUrl);
      setExportedVideoUrl(null);
    }

    try {
      const result = await generatePlayAlongVideo({
        song: activeSong,
        settings,
        previewSeconds: videoDurationChoice,
        onProgress: (pct, text) => {
          setExportPct(pct);
          setExportStatus(text);
        },
      });
      const url = URL.createObjectURL(result.blob);
      setExportedVideoUrl(url);
      setExportedFilename(result.filename);
      setExportPct(100);
      setExportStatus(`Ready · ${result.durationSec}s 16:9 landscape WebM`);
      pushToast({
        type: 'success',
        title: 'Play-along video ready',
        description: 'Preview it below or download to share.',
      });
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : 'Unable to generate video in this browser.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleSaveEvaluation = () => {
    if (!latestEvaluation) return;
    savePracticeSession(latestEvaluation);
    setLatestEvaluation(null);
    setActiveModal('my_lessons');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={closeModal}
    >
      <div
        className="studio-scroll max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#30354C] bg-[#181B2A] p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ========== VIDEO EXPORT ========== */}
        {activeModal === 'video_export' && activeSong && (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Film className="h-5 w-5 text-[#FFB43C]" />
                <div>
                  <h2 className="font-display text-xl font-bold text-[#F7F8FC]">
                    Generate Play-Along Video
                  </h2>
                  <p className="text-xs text-[#929BB5]">
                    16:9 landscape WebM (1280×720) with lyrics, chords, piano keys, and audio
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={exporting}
                aria-label="Close modal"
                className="rounded-lg p-1.5 text-[#929BB5] hover:bg-[#22263A] hover:text-[#F7F8FC] disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-[#2C324B] bg-[#121521] p-3.5 text-xs sm:grid-cols-4">
              <div>
                <div className="text-[#929BB5]">Song</div>
                <div className="mt-0.5 truncate font-semibold text-[#F7F8FC]">
                  {activeSong.title}
                </div>
              </div>
              <div>
                <div className="text-[#929BB5]">Key</div>
                <div className="mt-0.5 font-semibold text-[#FFB43C]">
                  {activeSong.originalKey} → {settings.targetKey}
                </div>
              </div>
              <div>
                <div className="text-[#929BB5]">Style</div>
                <div className="mt-0.5 font-semibold capitalize text-[#F7F8FC]">
                  {settings.playingStyle.replace('_', ' ')}
                </div>
              </div>
              <div>
                <div className="text-[#929BB5]">Length</div>
                <select
                  value={videoDurationChoice}
                  disabled={exporting}
                  onChange={(e) => setVideoDurationChoice(Number(e.target.value))}
                  className="mt-0.5 rounded bg-[#22263A] px-2 py-0.5 font-semibold text-[#F7F8FC] focus:outline-none"
                >
                  <option value={10}>10s clip</option>
                  <option value={14}>14s chorus</option>
                  <option value={24}>24s full pass</option>
                </select>
              </div>
            </div>

            {exportedVideoUrl && (
              <div className="mb-4 overflow-hidden rounded-xl border border-[#30354C] bg-black">
                <video
                  src={exportedVideoUrl}
                  controls
                  className="aspect-video w-full"
                />
                <div className="flex items-center justify-between bg-[#141724] px-3.5 py-2.5 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#4BD49A]">
                    <CheckCircle2 className="h-4 w-4" />
                    Export completed
                  </span>
                  <a
                    href={exportedVideoUrl}
                    download={exportedFilename}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#FFB43C] px-3 py-1.5 font-bold text-[#10121C] hover:bg-[#FFC159]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Video
                  </a>
                </div>
              </div>
            )}

            {(exporting || exportPct > 0) && !exportedVideoUrl && (
              <div className="mb-4 rounded-xl border border-[#2C324B] bg-[#141724] p-3.5">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#CBD3E8]">{exportStatus}</span>
                  <span className="font-bold text-[#FFB43C] tabular-nums">
                    {exportPct}%
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#10121C]">
                  <div
                    className="h-full rounded-full bg-[#FFB43C] transition-all duration-150"
                    style={{ width: `${exportPct}%` }}
                  />
                </div>
              </div>
            )}

            {exportError && (
              <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200">
                {exportError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                disabled={exporting}
                className="rounded-xl border border-[#30354C] bg-[#22263A] px-4 py-2 text-xs font-semibold text-[#E2E7F5] hover:bg-[#2B3049] disabled:opacity-45"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleStartVideoExport}
                disabled={exporting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFB43C] px-4 py-2 text-xs font-extrabold text-[#10121C] hover:bg-[#FFC159] disabled:opacity-55"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                {exporting
                  ? `Rendering (${exportPct}%)...`
                  : exportedVideoUrl
                    ? 'Render Again'
                    : 'Start Real-Time Render'}
              </button>
            </div>
          </div>
        )}

        {/* ========== PRACTICE CHECK ========== */}
        {activeModal === 'practice_check' && activeSong && (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Mic className="h-5 w-5 text-[#4BD49A]" />
                <div>
                  <h2 className="font-display text-xl font-bold text-[#F7F8FC]">
                    Practice Check
                  </h2>
                  <p className="text-xs text-[#929BB5]">
                    {activeSong.title} · Key of {settings.targetKey}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close practice check"
                className="rounded-lg p-1.5 text-[#929BB5] hover:bg-[#22263A] hover:text-[#F7F8FC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!latestEvaluation ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#2D334C] bg-[#121521] p-4 text-sm text-[#CBD3E8]">
                  <p className="font-semibold text-[#F7F8FC]">
                    Record real notes to receive an honest score
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#929BB5]">
                    Gospel Piano Studio only calculates timing, note, and chord accuracy
                    when actual piano key or keyboard inputs are captured during your
                    practice session. No placeholder scores are invented.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-[#CBD3E8]">
                    <span>
                      Input notes captured:{' '}
                      <strong className="text-[#FFB43C] tabular-nums">
                        {recordingNoteHits.length}
                      </strong>
                    </span>
                    <span>
                      Mic status:{' '}
                      <strong className="capitalize text-[#F7F8FC]">
                        {micPermissionStatus}
                      </strong>
                    </span>
                  </div>
                </div>

                {lastRecordingUrl && (
                  <div className="rounded-xl border border-[#2D334C] bg-[#121521] p-3">
                    <div className="mb-1.5 text-xs font-semibold text-[#E2E7F5]">
                      Latest microphone take
                    </div>
                    <audio src={lastRecordingUrl} controls className="w-full" />
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={toggleRecording}
                    className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold ${
                      isRecording
                        ? 'bg-red-500 text-white hover:bg-red-600'
                        : 'bg-[#FFB43C] text-[#10121C] hover:bg-[#FFC159]'
                    }`}
                  >
                    {isRecording ? (
                      <>
                        <Square className="h-3.5 w-3.5 fill-current" />
                        Stop &amp; Check Notes
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" />
                        Start Practice Recording
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-[#30354C] bg-[#121521] p-3 text-center">
                    <div className="text-[11px] text-[#929BB5]">Overall</div>
                    <div className="font-display mt-0.5 text-2xl font-extrabold text-[#4BD49A] tabular-nums">
                      {latestEvaluation.overallScore}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#30354C] bg-[#121521] p-3 text-center">
                    <div className="text-[11px] text-[#929BB5]">Timing</div>
                    <div className="font-display mt-0.5 text-2xl font-extrabold text-[#F7F8FC] tabular-nums">
                      {latestEvaluation.timingAccuracy}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#30354C] bg-[#121521] p-3 text-center">
                    <div className="text-[11px] text-[#929BB5]">Notes</div>
                    <div className="font-display mt-0.5 text-2xl font-extrabold text-[#468CFF] tabular-nums">
                      {latestEvaluation.noteAccuracy}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#30354C] bg-[#121521] p-3 text-center">
                    <div className="text-[11px] text-[#929BB5]">Chords</div>
                    <div className="font-display mt-0.5 text-2xl font-extrabold text-[#FF8C28] tabular-nums">
                      {latestEvaluation.chordAccuracy}%
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#2C324B] bg-[#141724] p-3.5">
                  <div className="mb-2 text-xs font-bold text-[#F7F8FC]">
                    Improvement Suggestions ({latestEvaluation.notesPlayed} notes analyzed)
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#CBD3E8]">
                    {latestEvaluation.suggestions.map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#FFB43C]" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {lastRecordingUrl && (
                  <audio src={lastRecordingUrl} controls className="w-full" />
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setLatestEvaluation(null)}
                    className="rounded-xl border border-[#30354C] bg-[#22263A] px-4 py-2 text-xs font-semibold text-[#E2E7F5]"
                  >
                    Record Another
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEvaluation}
                    className="rounded-xl bg-[#4BD49A] px-4 py-2 text-xs font-extrabold text-[#10121C] hover:bg-[#61DFA9]"
                  >
                    Save to My Lessons
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========== MY LESSONS ========== */}
        {activeModal === 'my_lessons' && (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F7F8FC]">
                  My Lessons
                </h2>
                <p className="text-xs text-[#929BB5]">
                  {savedLessonsCount} saved lessons · Stored locally in IndexedDB
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close my lessons"
                className="rounded-lg p-1.5 text-[#929BB5] hover:bg-[#22263A] hover:text-[#F7F8FC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-5 space-y-2">
              <div className="text-xs font-semibold text-[#E2E7F5]">
                Library Songs
              </div>
              {songs.map((song) => (
                <div
                  key={song.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2C324B] bg-[#121521] px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-[#F7F8FC]">
                      {song.title}
                    </div>
                    <div className="text-xs text-[#929BB5]">
                      {song.artist} · {formatTimeShort(song.durationSec)} · Key {song.originalKey}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        selectSong(song.id);
                        closeModal();
                      }}
                      className="rounded-lg bg-[#22263A] px-3 py-1.5 text-xs font-semibold text-[#F7F8FC] hover:bg-[#2B3049]"
                    >
                      Open
                    </button>
                    {song.completed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#4BD49A]">
                        <CheckCircle2 className="h-4 w-4" />
                        Saved
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => markSongCompleted(song.id)}
                        className="rounded-lg bg-[#FFB43C] px-3 py-1.5 text-xs font-bold text-[#10121C] hover:bg-[#FFC159]"
                      >
                        Mark Complete
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div>
              <div className="mb-2 text-xs font-semibold text-[#E2E7F5]">
                Practice History
              </div>
              <div className="space-y-2">
                {practiceHistory.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-[#2C324B] bg-[#141724] px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#F7F8FC]">
                        {p.songTitle}{' '}
                        <span className="font-normal text-[#929BB5]">
                          · Key {p.targetKey} · {p.date}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[#929BB5]">
                        Timing {p.timingAccuracy}% · Notes {p.noteAccuracy}% · Chords {p.chordAccuracy}%
                      </div>
                    </div>
                    <div className="font-display text-lg font-extrabold text-[#4BD49A] tabular-nums">
                      {p.overallScore}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ========== CHORD SHEET PREVIEW ========== */}
        {activeModal === 'chord_sheet' && activeSong && (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-display text-xl font-bold text-[#F7F8FC]">
                  Chord &amp; Practice Sheet
                </h2>
                <p className="text-xs text-[#929BB5]">
                  {activeSong.title} · {activeSong.originalKey} → {settings.targetKey} · {activeSong.bpm} BPM
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close chord sheet"
                className="rounded-lg p-1.5 text-[#929BB5] hover:bg-[#22263A] hover:text-[#F7F8FC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <pre className="studio-scroll max-h-[54vh] overflow-auto rounded-xl border border-[#2C324B] bg-[#10121C] p-4 font-mono text-[11.5px] leading-relaxed text-[#E2E7F5]">
              {buildChordSheetText(activeSong, settings)}
            </pre>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#30354C] bg-[#22263A] px-4 py-2 text-xs font-semibold text-[#F7F8FC] hover:bg-[#2B3049]"
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </button>
              <button
                type="button"
                onClick={() => {
                  exportChordSheet(activeSong, settings);
                  pushToast({
                    type: 'success',
                    title: 'Chord sheet downloaded',
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFB43C] px-4 py-2 text-xs font-bold text-[#10121C] hover:bg-[#FFC159]"
              >
                <Download className="h-3.5 w-3.5" />
                Download TXT
              </button>
            </div>
          </div>
        )}

        {/* ========== HELP & SHORTCUTS ========== */}
        {activeModal === 'help' && (
          <div>
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Keyboard className="h-5 w-5 text-[#FFB43C]" />
                <h2 className="font-display text-xl font-bold text-[#F7F8FC]">
                  Shortcuts &amp; Studio Guide
                </h2>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close help"
                className="rounded-lg p-1.5 text-[#929BB5] hover:bg-[#22263A] hover:text-[#F7F8FC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#2C324B] bg-[#121521] p-3.5 text-xs">
                <div className="mb-2 font-bold text-[#F7F8FC]">Playback Shortcuts</div>
                <ul className="space-y-1.5 text-[#CBD3E8]">
                  <li><kbd className="rounded bg-[#22263A] px-1.5 py-0.5 font-mono">Space</kbd> Play / Pause</li>
                  <li><kbd className="rounded bg-[#22263A] px-1.5 py-0.5 font-mono">←</kbd> Previous chord</li>
                  <li><kbd className="rounded bg-[#22263A] px-1.5 py-0.5 font-mono">→</kbd> Next chord</li>
                  <li><kbd className="rounded bg-[#22263A] px-1.5 py-0.5 font-mono">Shift + ←/→</kbd> Skip 5 seconds</li>
                  <li>Right-click / long-press any chord card to edit it</li>
                </ul>
              </div>

              <div className="rounded-xl border border-[#2C324B] bg-[#121521] p-3.5 text-xs">
                <div className="mb-2 font-bold text-[#F7F8FC]">Play the Piano Keys</div>
                <ul className="space-y-1.5 text-[#CBD3E8]">
                  <li>White keys (C4–E5): <span className="font-mono text-[#FFB43C]">A S D F G H J K L ;</span></li>
                  <li>Black keys: <span className="font-mono text-[#FFB43C]">W E · T Y U · O P</span></li>
                  <li>Bass octave (C3–B3): <span className="font-mono text-[#468CFF]">Z X C V B N M</span></li>
                  <li>Click or tap keys directly on touchscreens</li>
                </ul>
              </div>
            </div>

            <div className="mt-4 rounded-xl border border-[#2C324B] bg-[#121521] p-3.5 text-xs text-[#CBD3E8]">
              <div className="mb-1.5 font-bold text-[#FFB43C]">
                Stripped Mode (Default)
              </div>
              <p className="leading-relaxed text-[#929BB5]">
                Plays one sustained gospel chord per detected chord change with zero runs,
                fills, or metronome ticks so learners can lock in hand shapes beside the lead singer.
              </p>
              <div className="mt-3 border-t border-[#252A40] pt-2.5 text-[11px] text-[#929BB5]">
                Pipeline targets: {PIPELINE_TECHNOLOGIES.map((t) => t.name).join(' · ')}.
                Local browser uploads use simulated pipeline stages until connected to a backend worker.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
