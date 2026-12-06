import React from 'react';
import { CircleCheck, CircleSlash, Clock, ShieldAlert } from 'lucide-react';
import type { ReviewSection, ReviewStatus } from '../../types';
import type { ReviewSectionCounts } from '../../utils/analytics';
import { cn, REVIEW_SECTIONS } from '../../utils/formatters';

export function ReviewSectionTabs({
  value,
  counts,
  onChange,
  compact = false,
}: {
  value: ReviewSection;
  counts?: ReviewSectionCounts;
  onChange: (section: ReviewSection) => void;
  compact?: boolean;
}) {
  return (
    <div
      role="tablist"
      aria-label="Review classification sections"
      className={cn('flex flex-wrap items-center gap-2', compact ? 'gap-1.5' : 'gap-2')}
    >
      {REVIEW_SECTIONS.map((sec) => {
        const active = value === sec.value;
        const count = counts ? counts[sec.value] : undefined;
        return (
          <button
            key={sec.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(sec.value)}
            className={cn(
              'inline-flex items-center gap-2 rounded-btn border font-medium transition',
              compact ? 'h-8 px-2.5 text-[12px]' : 'h-9 px-3 text-meta',
              active
                ? 'border-accent bg-accent-strong text-white'
                : 'border-line bg-canvas/60 text-content-secondary hover:bg-elevated hover:text-content',
            )}
          >
            <span>{sec.label}</span>
            {typeof count === 'number' ? (
              <span
                className={cn(
                  'rounded px-1.5 py-0.5 text-[11px] font-semibold tnum',
                  active ? 'bg-white/20 text-white' : 'bg-elevated text-content-muted',
                )}
              >
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

const DECISION_OPTIONS: ReadonlyArray<{
  status: ReviewStatus;
  title: string;
  subtitle: string;
  activeClass: string;
  iconClass: string;
  icon: React.ReactNode;
}> = [
  {
    status: 'under_review',
    title: 'Activity Detected',
    subtitle: 'Confirmed dumping · falls in Activity Detected & Pending',
    activeClass: 'border-accent bg-accent/15 text-content',
    iconClass: 'text-accent',
    icon: <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  {
    status: 'resolved',
    title: 'Resolved Incident',
    subtitle: 'Activity cleared · falls in Resolved Incident',
    activeClass: 'border-ok bg-ok/15 text-content',
    iconClass: 'text-ok',
    icon: <CircleCheck className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  {
    status: 'false_positive',
    title: 'False Detection',
    subtitle: 'No dumping occurred · falls in False Detection',
    activeClass: 'border-content-muted bg-elevated text-content',
    iconClass: 'text-content-secondary',
    icon: <CircleSlash className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
  {
    status: 'pending',
    title: 'Pending Review',
    subtitle: 'Hold for verification · stays in Pending',
    activeClass: 'border-warn bg-warn/15 text-content',
    iconClass: 'text-warn',
    icon: <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />,
  },
];

export function ReviewDecisionCards({
  value,
  onChange,
}: {
  value: ReviewStatus;
  onChange: (status: ReviewStatus) => void;
}) {
  return (
    <div role="radiogroup" aria-label="Detection review outcome" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {DECISION_OPTIONS.map((opt) => {
        const selected = value === opt.status;
        return (
          <button
            key={opt.status}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(opt.status)}
            className={cn(
              'flex items-start gap-2.5 rounded-btn border p-3 text-left transition',
              selected
                ? opt.activeClass
                : 'border-line bg-surface/60 text-content-secondary hover:bg-elevated/60 hover:text-content',
            )}
          >
            <span className={cn('mt-0.5', selected ? opt.iconClass : 'text-content-muted')}>{opt.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-meta font-semibold text-content">{opt.title}</span>
              <span className="mt-0.5 block text-[11px] leading-snug text-content-muted">{opt.subtitle}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
