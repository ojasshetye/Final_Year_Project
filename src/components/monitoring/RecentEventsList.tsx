import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { Incident } from '../../types';
import { formatTimeOnly, patternShortLabel, timeAgo } from '../../utils/formatters';
import { Card, CardHeader, EmptyState, ReviewStatusBadge, WarningStatusBadge } from '../ui/Primitives';

export function RecentEventsList({ incidents, limit = 6 }: { incidents: Incident[]; limit?: number }) {
  const list = incidents.slice(0, limit);

  return (
    <Card>
      <CardHeader
        title="Recent detection events"
        subtitle="Newest first · updates without reload"
        action={
          <Link
            to="/alerts"
            className="inline-flex items-center gap-1 text-meta font-medium text-accent hover:underline"
          >
            Alerts
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        }
      />
      {list.length === 0 ? (
        <EmptyState
          title="No detections yet"
          description="Detection events will appear here during dataset monitoring."
        />
      ) : (
        <ul className="divide-y divide-line">
          {list.map((inc) => (
            <li key={inc.id}>
              <Link
                to={`/incidents/${inc.id}`}
                className="block px-4 py-3 transition hover:bg-elevated/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-meta">
                    <span className="tnum font-medium text-content">{inc.id}</span>
                    {inc.datasetVideoName ? (
                      <>
                        <span className="text-content-muted" aria-hidden="true">·</span>
                        <span className="truncate text-content-muted">{inc.datasetVideoName}</span>
                      </>
                    ) : inc.simulated ? (
                      <>
                        <span className="text-content-muted" aria-hidden="true">·</span>
                        <span className="text-warn">Simulated</span>
                      </>
                    ) : null}
                  </div>
                  <span className="tnum shrink-0 text-[11px] text-content-muted">
                    {formatTimeOnly(inc.detectedAt)}
                  </span>
                </div>
                <p className="mt-1 text-meta text-content-secondary">
                  {patternShortLabel(inc.detectionPattern)}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <WarningStatusBadge status={inc.warningStatus} />
                  <ReviewStatusBadge status={inc.reviewStatus} />
                  <span className="text-[11px] text-content-muted">{timeAgo(inc.detectedAt)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
