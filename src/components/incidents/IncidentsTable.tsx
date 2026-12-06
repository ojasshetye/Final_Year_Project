import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Inbox } from 'lucide-react';
import type { Incident } from '../../types';
import { formatDateOnly, formatDateTime, formatTimeOnly, patternShortLabel } from '../../utils/formatters';
import { EmptyState, ErrorState, ReviewStatusBadge, TableSkeleton, WarningStatusBadge } from '../ui/Primitives';

export function IncidentsTable({
  incidents,
  loading = false,
  error,
  onRetry,
  emptyTitle = 'No incidents found',
  emptyDescription = 'Adjust the filters or run a dataset demonstration.',
  emptyAction,
}: {
  incidents: Incident[];
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
}) {
  if (loading) {
    return (
      <div className="px-6 py-6">
        <TableSkeleton rows={6} />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Could not load incidents" description={error} onRetry={onRetry} />;
  }

  if (!incidents.length) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        icon={<Inbox className="h-5 w-5" aria-hidden="true" />}
        action={emptyAction}
      />
    );
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block scroll-thin">
        <table className="w-full min-w-[880px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="table-head px-6 py-3">
                Incident ID
              </th>
              <th scope="col" className="table-head px-4 py-3">
                Location (FK)
              </th>
              <th scope="col" className="table-head px-4 py-3">
                Detected time
              </th>
              <th scope="col" className="table-head px-4 py-3">
                Detection type
              </th>
              <th scope="col" className="table-head px-4 py-3">
                Warning outcome
              </th>
              <th scope="col" className="table-head px-4 py-3">
                Review status
              </th>
              <th scope="col" className="table-head px-6 py-3 text-right">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {incidents.map((inc) => (
              <tr key={inc.id} className="transition-colors hover:bg-elevated/50">
                <td className="px-6 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tnum whitespace-nowrap font-[var(--font-mono)] text-body font-medium text-content">
                      {inc.id}
                    </span>
                    {inc.datasetVideoName ? (
                      <span className="text-meta text-accent">· {inc.datasetVideoName}</span>
                    ) : inc.simulated ? (
                      <span className="text-[11px] font-medium text-content-muted">· Simulated</span>
                    ) : null}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <span className="block text-body text-content-secondary">
                    {inc.location?.locationName || 'Unmapped location'}
                  </span>
                  <span className="block font-[var(--font-mono)] text-[11px] text-content-muted tnum">
                    {inc.locationId || inc.location?.locationId || '—'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <span className="block whitespace-nowrap text-body text-content-secondary tnum">
                    {formatDateOnly(inc.detectedAt)}
                  </span>
                  <span className="block whitespace-nowrap text-meta text-content-muted tnum">
                    {formatTimeOnly(inc.detectedAt)}
                  </span>
                </td>
                <td className="px-4 py-3 text-body text-content-secondary">
                  {patternShortLabel(inc.detectionPattern)}
                </td>
                <td className="px-4 py-3">
                  <WarningStatusBadge status={inc.warningStatus} />
                </td>
                <td className="px-4 py-3">
                  <ReviewStatusBadge status={inc.reviewStatus} />
                </td>
                <td className="px-6 py-3 text-right">
                  <Link
                    to={`/incidents/${inc.id}`}
                    className="inline-flex items-center gap-1 text-meta font-medium text-accent hover:underline"
                  >
                    View Details
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-line md:hidden">
        {incidents.map((inc) => (
          <li key={inc.id} className="px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="tnum font-[var(--font-mono)] text-body font-medium text-content">{inc.id}</span>
              {inc.datasetVideoName ? (
                <span className="truncate text-meta text-accent">{inc.datasetVideoName}</span>
              ) : inc.simulated ? (
                <span className="text-[11px] text-content-muted">Simulated</span>
              ) : null}
            </div>
            <p className="mt-1 text-meta text-content-secondary">
              {inc.location?.locationName || 'Unmapped'} ({inc.locationId || inc.location?.locationId || '—'})
            </p>
            <p className="mt-0.5 text-meta text-content-muted tnum">{formatDateTime(inc.detectedAt)}</p>
            <p className="mt-0.5 text-meta text-content-muted">{patternShortLabel(inc.detectionPattern)}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <WarningStatusBadge status={inc.warningStatus} />
              <ReviewStatusBadge status={inc.reviewStatus} />
            </div>
            <Link
              to={`/incidents/${inc.id}`}
              className="mt-3 inline-flex h-9 items-center rounded-btn border border-line px-3 text-meta font-medium text-content transition hover:bg-elevated"
            >
              View Details
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
