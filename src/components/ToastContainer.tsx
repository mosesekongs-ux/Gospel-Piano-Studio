import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useStudio } from '@/src/context/StudioContext';

export function ToastContainer() {
  const { toasts, dismissToast } = useStudio();

  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed right-4 bottom-4 z-[60] flex w-full max-w-xs flex-col gap-2"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const icon =
          toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4BD49A]" />
          ) : toast.type === 'error' || toast.type === 'warning' ? (
            <AlertCircle
              className={`h-4 w-4 shrink-0 ${
                toast.type === 'error' ? 'text-red-400' : 'text-[#FFB43C]'
              }`}
            />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-[#468CFF]" />
          );

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-[#30354C] bg-[#181B2A]/95 p-3 shadow-xl backdrop-blur-md"
          >
            {icon}
            <div className="min-w-0 flex-1 leading-snug">
              <div className="text-xs font-bold text-[#F7F8FC]">{toast.title}</div>
              {toast.description && (
                <div className="mt-0.5 text-[11px] text-[#929BB5]">
                  {toast.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 text-[#7E87A3] hover:text-[#F7F8FC]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
