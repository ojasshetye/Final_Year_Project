import React, { forwardRef, useEffect } from 'react';
import {
  CircleAlert,
  CircleCheck,
  CircleSlash,
  Clock,
  Inbox,
  LoaderCircle,
  RefreshCw,
  ShieldAlert,
  TriangleAlert,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { ReviewStatus, WarningExecutionStatus } from '../../types';
import { cn, reviewStatusLabel, warningStatusLabel } from '../../utils/formatters';

export function BrandLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn('h-8 w-8 shrink-0', className)}
      role="img"
      aria-label="CleanWatch AI logo"
    >
      <path
        d="M16 2.5 27.5 7v9.2C27.5 23.4 22.5 27.6 16 29.5 9.5 27.6 4.5 23.4 4.5 16.2V7z"
        fill="#0284C7"
        stroke="#38BDF8"
        strokeWidth="1.2"
      />
      <path d="M16 8.8c4.6 1.4 6.9 4.6 6.9 8.9-4.6 0-8.2-2.4-9.2-6.6" fill="#10B981" />
      <path d="M13.7 17.6c1.6 1.5 3.6 2.4 5.8 2.6" stroke="#0F172A" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

export function Brand({ compact = false, onDark = false }: { compact?: boolean; onDark?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <BrandLogo />
      {!compact ? (
        <span className="leading-tight">
          <span
            className={cn(
              'block whitespace-nowrap font-[var(--font-display)] text-[16px] font-semibold',
              onDark ? 'text-sidebar-text' : 'text-content',
            )}
          >
            CleanWatch AI
          </span>
          <span
            className={cn(
              'block whitespace-nowrap text-[11px]',
              onDark ? 'text-sidebar-muted' : 'text-content-muted',
            )}
          >
            Illegal Dumping Detection
          </span>
        </span>
      ) : null}
    </div>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
type ButtonSize = 'sm' | 'md';

const BTN_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-accent-strong text-white border border-accent-strong hover:bg-accent-hover hover:border-accent-hover shadow-sm',
  secondary: 'bg-surface/60 text-content border border-line hover:bg-elevated hover:border-content-muted/50',
  danger: 'bg-alert-fill text-white border border-alert-fill hover:bg-alert-fill/90 shadow-sm',
  ghost: 'bg-transparent text-content-secondary border border-transparent hover:bg-elevated hover:text-content',
};

const BTN_SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-meta gap-2',
  md: 'h-11 px-4 text-body gap-2',
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    icon,
    iconRight,
    block = false,
    className,
    children,
    disabled,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-btn font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60',
        BTN_VARIANTS[variant],
        BTN_SIZES[size],
        block && 'w-full',
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : icon}
      {children}
      {iconRight}
    </button>
  );
});

export type BadgeTone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral';

const BADGE_TONES: Record<BadgeTone, string> = {
  ok: 'border-ok/40 bg-ok/10 text-ok',
  warn: 'border-warn/40 bg-warn/10 text-warn',
  danger: 'border-alert/45 bg-alert/10 text-alert',
  info: 'border-accent/40 bg-accent/10 text-accent',
  neutral: 'border-line bg-elevated text-content-secondary',
};

export function Badge({
  tone = 'neutral',
  icon,
  children,
  className,
  dot = false,
}: {
  tone?: BadgeTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-0.5 text-meta font-medium',
        BADGE_TONES[tone],
        className,
      )}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" /> : icon}
      {children}
    </span>
  );
}

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  const map: Record<ReviewStatus, { tone: BadgeTone; icon: React.ReactNode }> = {
    pending: { tone: 'warn', icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" /> },
    under_review: { tone: 'info', icon: <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" /> },
    resolved: { tone: 'ok', icon: <CircleCheck className="h-3.5 w-3.5" aria-hidden="true" /> },
    false_positive: { tone: 'neutral', icon: <CircleSlash className="h-3.5 w-3.5" aria-hidden="true" /> },
  };
  const cfg = map[status] || map.pending;
  return (
    <Badge tone={cfg.tone} icon={cfg.icon}>
      {reviewStatusLabel(status)}
    </Badge>
  );
}

export function WarningStatusBadge({ status }: { status: WarningExecutionStatus }) {
  const map: Record<WarningExecutionStatus, { tone: BadgeTone; icon: React.ReactNode }> = {
    ready: { tone: 'ok', icon: <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> },
    triggering: { tone: 'warn', icon: <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> },
    played: { tone: 'ok', icon: <Volume2 className="h-3.5 w-3.5" aria-hidden="true" /> },
    failed: { tone: 'danger', icon: <VolumeX className="h-3.5 w-3.5" aria-hidden="true" /> },
    unknown: { tone: 'neutral', icon: <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" /> },
  };
  const cfg = map[status] || map.unknown;
  return (
    <Badge tone={cfg.tone} icon={cfg.icon}>
      {warningStatusLabel(status)}
    </Badge>
  );
}

export function Card({
  children,
  className,
  id,
}: {
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={cn('card', className)}>
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  icon,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-line px-6 py-4', className)}>
      <div className="flex items-start gap-3">
        {icon ? <span className="mt-0.5 text-content-muted">{icon}</span> : null}
        <div>
          <h2 className="text-card-title text-content">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-meta text-content-muted">{subtitle}</p> : null}
        </div>
      </div>
      {action ? <div className="flex flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  );
}

export function MetricCard({
  label,
  value,
  icon,
  hint,
  tone = 'default',
  loading,
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  hint?: string;
  tone?: 'default' | 'warn' | 'ok' | 'danger';
  loading?: boolean;
}) {
  const cardTone = {
    default: 'border-line',
    warn: 'border-warn/40',
    ok: 'border-ok/40',
    danger: 'border-alert/45',
  };
  const iconTone = {
    default: 'bg-accent/15 text-accent ring-1 ring-accent/25',
    warn: 'bg-warn/15 text-warn ring-1 ring-warn/25',
    ok: 'bg-ok/15 text-ok ring-1 ring-ok/25',
    danger: 'bg-alert/15 text-alert ring-1 ring-alert/25',
  };
  return (
    <div className={cn('card card-pad flex flex-col justify-between gap-3', cardTone[tone])}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-meta font-medium text-content-muted">{label}</p>
        <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-btn', iconTone[tone])}>
          {icon}
        </span>
      </div>
      <div>
        {loading ? (
          <div className="h-9 w-16 animate-pulse rounded bg-elevated" aria-hidden="true" />
        ) : (
          <p className="text-metric tnum text-content">{value}</p>
        )}
        {hint ? <p className="mt-1 text-meta text-content-muted">{hint}</p> : null}
      </div>
    </div>
  );
}

export function MetricSkeleton() {
  return (
    <div className="card card-pad">
      <div className="h-3 w-24 animate-pulse rounded bg-elevated" aria-hidden="true" />
      <div className="mt-4 h-9 w-16 animate-pulse rounded bg-elevated" aria-hidden="true" />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-elevated text-content-muted">
        {icon || <Inbox className="h-5 w-5" aria-hidden="true" />}
      </span>
      <p className="mt-4 text-card-title text-content">{title}</p>
      {description ? <p className="mt-1 max-w-md text-body text-content-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  onRetry,
  retryLabel = 'Try again',
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-alert/10 text-alert">
        <CircleAlert className="h-5 w-5" aria-hidden="true" />
      </span>
      <p className="mt-4 text-card-title text-content">{title}</p>
      {description ? <p className="mt-1 max-w-md text-body text-content-muted">{description}</p> : null}
      {onRetry ? (
        <Button
          variant="secondary"
          className="mt-4"
          onClick={onRetry}
          icon={<RefreshCw className="h-4 w-4" aria-hidden="true" />}
        >
          {retryLabel}
        </Button>
      ) : null}
    </div>
  );
}

export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <div className="h-4 w-1/5 animate-pulse rounded bg-elevated" />
          <div className="h-4 w-1/4 animate-pulse rounded bg-elevated" />
          <div className="h-4 flex-1 animate-pulse rounded bg-elevated" />
          <div className="h-4 w-16 animate-pulse rounded bg-elevated" />
        </div>
      ))}
    </div>
  );
}

export function ToggleSwitch({
  id,
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <label htmlFor={id} className="text-body font-medium text-content">
          {label}
        </label>
        {description ? <p className="mt-0.5 text-meta text-content-muted">{description}</p> : null}
      </div>
      <button
        type="button"
        id={id}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full border transition-colors',
          checked ? 'border-accent bg-accent-strong' : 'border-line bg-line',
          disabled && 'cursor-not-allowed opacity-60',
        )}
      >
        <span
          className={cn(
            'absolute left-0 top-1/2 h-[18px] w-[18px] -translate-y-1/2 rounded-full bg-white shadow-sm ring-1 ring-black/10 transition-transform',
            checked ? 'translate-x-[23px]' : 'translate-x-[3px]',
          )}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  footer,
  widthClassName = 'max-w-lg',
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  widthClassName?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative w-full rounded-card border border-line bg-surface shadow-raised animate-fade-in',
          widthClassName,
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-4">
          <div>
            <h2 className="text-card-title text-content">{title}</h2>
            {description ? <p className="mt-0.5 text-meta text-content-muted">{description}</p> : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-btn p-1 text-content-muted transition hover:bg-elevated hover:text-content"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="px-6 py-4">{children}</div>
        {footer ? <div className="border-t border-line px-6 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onCancel} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-md rounded-card border border-line bg-surface p-6 shadow-raised animate-fade-in"
      >
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
              destructive ? 'bg-alert/10 text-alert' : 'bg-accent/10 text-accent',
            )}
          >
            <TriangleAlert className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-card-title text-content">{title}</h2>
            <p className="mt-2 text-body text-content-secondary">{description}</p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="rounded-btn p-1 text-content-muted transition hover:bg-elevated hover:text-content"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
