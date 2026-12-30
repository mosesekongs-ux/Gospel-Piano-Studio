import React from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useStudio } from '@/src/context/StudioContext';
import { STAGE_LABELS } from '@/src/services/processingPipeline';

/**
 * Only visible while a song is actively uploading/separating/analyzing or failed.
 * Automatically disappears once processing reaches Done (100%) so it never blocks
 * the Play button or steals vertical space from the piano learning stage.
 */
export function BottomStatusBar() {
  const { activeSong, statusMessage } = useStudio();

  if (!activeSong || activeSong.stage === 'done') {
    return null;
  }

  const isFailed = activeSong.stage === 'failed';
  const progress = activeSong.progress ?? 0;

  return (
    <div className="flex shrink-0 items-center gap-3 rounded-xl border border-[#2A304A] bg-[#181B2A] px-3.5 py-2 shadow-[0_8px_20px_rgba(0,0,0,0.28)]">
      {isFailed ? (
        <AlertCircle className="h-5 w-5 shrink-0 text-red-400" />
      ) : (
        <CheckCircle2 className="h-5 w-5 shrink-0 text-[#468CFF]" />
      )}
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center justify-between gap-2 text-[11.5px]">
          <span className="truncate font-semibold text-[#F7F8FC]">
            {isFailed
              ? activeSong.errorMessage || 'Processing failed — retry from Library'
              : statusMessage || `${STAGE_LABELS[activeSong.stage]}...`}
          </span>
          <span className="shrink-0 font-bold text-[#F7F8FC] tabular-nums">
            {progress}%
          </span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[#10121C]">
          <div
            className={`h-full rounded-full transition-all duration-200 ${
              isFailed ? 'bg-red-500' : 'bg-[#468CFF]'
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>
    </div>
  );
}
