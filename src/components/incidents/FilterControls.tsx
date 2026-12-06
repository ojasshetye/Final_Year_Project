import React from 'react';
import { RotateCcw, Search } from 'lucide-react';
import { PATTERNS, REVIEW_STATUSES, cn } from '../../utils/formatters';
import { Button } from '../ui/Primitives';

export const PATTERN_OPTIONS = [
  { value: 'all', label: 'All detection types' },
  ...PATTERNS.map((p) => ({ value: p.value, label: p.shortLabel })),
];

export const REVIEW_OPTIONS = [
  { value: 'all', label: 'All review states' },
  ...REVIEW_STATUSES.map((r) => ({ value: r.value, label: r.label })),
];

export function FilterBar({
  children,
  onClear,
  clearDisabled,
}: {
  children: React.ReactNode;
  onClear?: () => void;
  clearDisabled?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3 border-b border-line px-6 py-4 md:flex-row md:flex-wrap md:items-end">
      {children}
      {onClear ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={onClear}
          disabled={clearDisabled}
          className="md:ml-auto"
          icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
        >
          Clear Filters
        </Button>
      ) : null}
    </div>
  );
}

export function SearchInput({
  id,
  label,
  value,
  onChange,
  onSubmit,
  placeholder = 'Search…',
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn('w-full md:w-56', className)}>
      <label htmlFor={id} className="mb-2 block text-meta font-medium text-content-secondary">
        {label}
      </label>
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
          aria-hidden="true"
        />
        <input
          id={id}
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onSubmit?.();
            }
          }}
          placeholder={placeholder}
          className="input-base pl-9"
        />
      </div>
    </div>
  );
}

export function SelectFilter({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="w-full md:w-48">
      <label htmlFor={id} className="mb-2 block text-meta font-medium text-content-secondary">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input-base cursor-pointer"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function DateInput({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="w-full md:w-40">
      <label htmlFor={id} className="mb-2 block text-meta font-medium text-content-secondary">
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="input-base tnum"
      />
    </div>
  );
}
