import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudUpload,
  FolderOpen,
  Music,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useStudio } from '@/src/context/StudioContext';
import { STAGE_LABELS } from '@/src/services/processingPipeline';

export function LibraryPanel({
  onCloseMobile,
}: {
  onCloseMobile?: () => void;
}) {
  const {
    songs,
    activeSongId,
    selectSong,
    uploadAudioFiles,
    retrySongProcessing,
    deleteSong,
    libraryCollapsed,
    setLibraryCollapsed,
  } = useStudio();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  if (libraryCollapsed && !onCloseMobile) {
    return (
      <aside className="hidden w-12 shrink-0 flex-col items-center rounded-2xl border border-[#252A40] bg-[#181B2A] py-3 lg:flex">
        <button
          type="button"
          onClick={() => setLibraryCollapsed(false)}
          aria-label="Expand library panel"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#CBD3E8] hover:bg-[#22263A]"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <div className="mt-4 flex flex-col items-center gap-3">
          <FolderOpen className="h-5 w-5 text-[#F7F8FC]" />
          <span className="text-[11px] font-semibold text-[#929BB5] tabular-nums">
            {songs.length}
          </span>
        </div>
      </aside>
    );
  }

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    uploadAudioFiles(files);
  };

  return (
    <aside
      aria-label="Song library"
      className="flex h-full w-full flex-col rounded-2xl border border-[#252A40] bg-[#181B2A] p-3.5 shadow-[0_14px_30px_rgba(0,0,0,0.3)] lg:w-[244px] lg:shrink-0 xl:w-[258px]"
    >
      {/* Header */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FolderOpen className="h-5 w-5 text-[#F7F8FC]" />
          <h2 className="font-display text-[17px] font-bold text-[#F7F8FC]">
            Library
          </h2>
        </div>
        <button
          type="button"
          onClick={() => {
            if (onCloseMobile) onCloseMobile();
            else setLibraryCollapsed(true);
          }}
          aria-label="Collapse library panel"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#929BB5] transition-colors hover:bg-[#22263A] hover:text-[#F7F8FC]"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      {/* Drag & Drop Upload Box */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-3 py-5 text-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB43C] ${
          isDragging
            ? 'border-[#FFB43C] bg-[#FFB43C]/10'
            : 'border-[#38405D] bg-[#141724]/60 hover:border-[#468CFF]/70 hover:bg-[#1D2235]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          multiple
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <CloudUpload className="mb-2 h-8 w-8 text-[#F7F8FC]" strokeWidth={1.7} />
        <span className="text-[13.5px] font-bold text-[#F7F8FC]">
          Upload a Gospel Song
        </span>
        <span className="mt-1 text-[11.5px] text-[#929BB5]">
          Drag &amp; drop or browse files
        </span>
      </div>

      {/* Queue Heading */}
      <div className="mt-4 mb-2.5 flex items-center justify-between">
        <span className="text-[12.5px] font-semibold text-[#E2E7F5]">
          Song Queue ({songs.length})
        </span>
      </div>

      {/* Song Queue List */}
      <div className="studio-scroll flex flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
        {songs.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#30354C] bg-[#141724]/40 px-3 py-6 text-center">
            <Music className="mb-2 h-6 w-6 text-[#6F7894]" />
            <p className="text-[12.5px] font-medium text-[#CBD3E8]">
              No songs in queue
            </p>
            <p className="mt-1 text-[11px] text-[#929BB5]">
              Upload an audio file to get started.
            </p>
          </div>
        ) : (
          songs.map((song) => {
            const isActive = song.id === activeSongId;
            const isDone = song.stage === 'done';
            const isFailed = song.stage === 'failed';
            const isProcessing = !isDone && !isFailed;
            const circumference = 2 * Math.PI * 8;
            const strokeOffset =
              circumference - (Math.min(100, Math.max(0, song.progress)) / 100) * circumference;

            return (
              <div
                key={song.id}
                onClick={() => {
                  selectSong(song.id);
                  onCloseMobile?.();
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectSong(song.id);
                    onCloseMobile?.();
                  }
                }}
                className={`group relative flex cursor-pointer flex-col rounded-xl border p-3 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB43C] ${
                  isActive
                    ? 'border-[#468CFF]/65 bg-gradient-to-br from-[#233256] via-[#1C243D] to-[#1A2033] shadow-[0_8px_18px_rgba(0,0,0,0.28)]'
                    : isFailed
                      ? 'border-red-500/40 bg-red-950/20 hover:bg-red-950/30'
                      : 'border-[#2D334B] bg-[#1F2335] hover:border-[#414968] hover:bg-[#24293F]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#10121C]/50 text-[#E2E7F5]">
                    <Music className="h-4 w-4" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <h3 className="truncate text-[13px] leading-snug font-bold text-[#F7F8FC]">
                        {song.title}
                      </h3>

                      {/* Status indicator icon */}
                      <div className="shrink-0">
                        {isDone ? (
                          <CheckCircle2 className="h-4 w-4 text-[#4BD49A]" />
                        ) : isFailed ? (
                          <AlertCircle className="h-4 w-4 text-red-400" />
                        ) : (
                          <svg
                            width="18"
                            height="18"
                            viewBox="0 0 20 20"
                            aria-label={`${song.progress}% processing`}
                          >
                            <circle
                              cx="10"
                              cy="10"
                              r="8"
                              fill="none"
                              stroke="#30354C"
                              strokeWidth="2.4"
                            />
                            <circle
                              cx="10"
                              cy="10"
                              r="8"
                              fill="none"
                              stroke="#468CFF"
                              strokeWidth="2.4"
                              strokeLinecap="round"
                              strokeDasharray={circumference}
                              strokeDashoffset={strokeOffset}
                              transform="rotate(-90 10 10)"
                            />
                          </svg>
                        )}
                      </div>
                    </div>

                    <p className="truncate text-[11.5px] text-[#B4BDD6]">
                      {song.artist}
                    </p>
                    <p className="mt-1 truncate text-[10.5px] text-[#8E98B3]">
                      {song.fileSizeLabel} · {song.uploadedAt}
                    </p>
                  </div>
                </div>

                {/* Progress Bar + Percentage */}
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="h-[6px] flex-1 overflow-hidden rounded-full bg-[#10121C]/70">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isDone
                          ? 'bg-[#4BD49A]'
                          : isFailed
                            ? 'bg-red-500'
                            : 'bg-[#468CFF]'
                      }`}
                      style={{ width: `${song.progress}%` }}
                    />
                  </div>
                  <span className="w-8 text-right text-[11px] font-bold text-[#E2E7F5] tabular-nums">
                    {song.progress}%
                  </span>
                </div>

                {/* Stage text & actions */}
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <span
                    className={`truncate text-[10.5px] font-medium ${
                      isFailed
                        ? 'text-red-300'
                        : isProcessing
                          ? 'text-[#6FA8FF]'
                          : 'text-[#8E98B3]'
                    }`}
                  >
                    {isDone
                      ? song.fileName
                      : isFailed
                        ? 'Processing failed'
                        : `${STAGE_LABELS[song.stage]}...`}
                  </span>

                  <div className="flex shrink-0 items-center gap-1">
                    {isFailed && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          retrySongProcessing(song.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-md bg-red-500/20 px-1.5 py-0.5 text-[10.5px] font-semibold text-red-200 hover:bg-red-500/35"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Retry
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteSong(song.id);
                      }}
                      title="Delete song"
                      aria-label={`Delete ${song.title}`}
                      className="rounded-md p-1 text-[#7E87A3] opacity-70 transition-all hover:bg-[#10121C]/60 hover:text-red-300 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
