import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from '../utils/formatters';

export type ToastVariant = 'success' | 'danger' | 'warning' | 'info';

export interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
  duration?: number;
}

interface ToastItem extends ToastInput {
  id: number;
}

interface ToastContextValue {
  push: (toast: ToastInput) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_STYLES: Record<ToastVariant, string> = {
  success: 'border-ok/40 bg-ok/10 text-content',
  danger: 'border-alert/60 bg-alert/15 text-content',
  warning: 'border-warn/50 bg-warn/10 text-content',
  info: 'border-accent/40 bg-accent/10 text-content',
};

function ToastIcon({ variant }: { variant: ToastVariant }) {
  switch (variant) {
    case 'success':
      return <CircleCheck className="h-5 w-5 text-ok" aria-hidden="true" />;
    case 'danger':
      return <TriangleAlert className="h-5 w-5 text-alert" aria-hidden="true" />;
    case 'warning':
      return <TriangleAlert className="h-5 w-5 text-warn" aria-hidden="true" />;
    default:
      return <Info className="h-5 w-5 text-accent" aria-hidden="true" />;
  }
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const push = useCallback(
    (toast: ToastInput) => {
      const id = Date.now() + Math.floor(Math.random() * 10000);
      const duration = toast.duration ?? 6000;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      if (duration > 0) window.setTimeout(() => dismiss(id), duration);
    },
    [dismiss],
  );

  const value = useMemo(() => ({ push }), [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[380px]"
        role="region"
        aria-label="Notifications"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              'pointer-events-auto flex w-full items-start gap-3 rounded-card border bg-surface p-4 shadow-raised animate-slide-in',
              TOAST_STYLES[t.variant || 'info'],
            )}
          >
            <span className="mt-0.5 shrink-0">
              <ToastIcon variant={t.variant || 'info'} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-body font-medium text-content">{t.title}</p>
              {t.description ? <p className="mt-1 text-meta text-content-secondary">{t.description}</p> : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="rounded-btn p-1 text-content-muted transition hover:bg-elevated hover:text-content"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
