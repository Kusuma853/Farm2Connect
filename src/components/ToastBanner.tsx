import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { EASE_EDITORIAL } from './MotionPrimitives';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  title: string;
  description?: string;
}

interface ToastBannerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastBanner({ toasts, onDismiss }: ToastBannerProps) {
  return (
    <div
      className="fixed top-20 right-4 sm:right-6 z-[100] flex flex-col gap-2.5 w-[min(92vw,376px)] pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => {
          const isError = toast.tone === 'error';
          const isSuccess = toast.tone === 'success';
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, x: 24, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 20, scale: 0.96 }}
              transition={{ duration: 0.26, ease: EASE_EDITORIAL }}
              role={isError ? 'alert' : 'status'}
              className={`pointer-events-auto relative overflow-hidden rounded-2xl p-4 shadow-elevated border backdrop-blur-xl flex items-start gap-3 ${
                isError
                  ? 'bg-[#2C1212]/94 text-[#FEE2E2] border-red-400/28'
                  : isSuccess
                    ? 'bg-[#123D2A]/94 text-[#F8FAF5] border-[#B7E36A]/32'
                    : 'bg-[#F8FAF5]/94 text-[#123D2A] border-[#123D2A]/14'
              }`}
            >
              <span
                className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                  isError
                    ? 'bg-red-400/18 text-red-300'
                    : isSuccess
                      ? 'bg-[#B7E36A]/18 text-[#B7E36A]'
                      : 'bg-[#4CAF50]/12 text-[#1E6B2E]'
                }`}
              >
                {isError ? (
                  <AlertCircle className="w-4 h-4" />
                ) : isSuccess ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Info className="w-4 h-4" />
                )}
              </span>
              <div className="flex-1 min-w-0 pt-0.5">
                <p className="text-sm font-semibold leading-snug tracking-[-0.01em]">
                  {toast.title}
                </p>
                {toast.description && (
                  <p
                    className={`mt-1 text-xs leading-relaxed ${
                      isError
                        ? 'text-red-200/90'
                        : isSuccess
                          ? 'text-white/78'
                          : 'text-[#466052]'
                    }`}
                  >
                    {toast.description}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Dismiss notification"
                className={`p-1.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                  isError || isSuccess
                    ? 'hover:bg-white/12 text-white/70 hover:text-white'
                    : 'hover:bg-[#123D2A]/8 text-[#466052] hover:text-[#123D2A]'
                }`}
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <span
                aria-hidden="true"
                className={`toast-progress-bar absolute bottom-0 inset-x-0 h-[2px] ${
                  isError
                    ? 'bg-red-400/75'
                    : isSuccess
                      ? 'bg-[#B7E36A]/85'
                      : 'bg-[#4CAF50]/65'
                }`}
              />
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
