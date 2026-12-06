import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Volume2, VolumeX } from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import { collectWarningLogs } from '../utils/analytics';
import { formatDateTime, patternShortLabel } from '../utils/formatters';
import { FilterBar, SearchInput, SelectFilter } from '../components/incidents/FilterControls';
import { Card, CardHeader, EmptyState, MetricCard, ReviewStatusBadge, WarningStatusBadge } from '../components/ui/Primitives';

const STATUS_OPTIONS = [
  { value: 'all', label: 'All execution states' },
  { value: 'played', label: 'Played' },
  { value: 'failed', label: 'Failed' },
  { value: 'ready', label: 'Ready' },
];

export function WarningLogsPage() {
  const { incidents } = useAppStore();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const allLogs = useMemo(() => collectWarningLogs(incidents), [incidents]);
  const playedCount = useMemo(() => allLogs.filter((l) => l.executionStatus === 'played').length, [allLogs]);
  const failedCount = useMemo(() => allLogs.filter((l) => l.executionStatus === 'failed').length, [allLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allLogs.filter((log) => {
      if (statusFilter !== 'all' && log.executionStatus !== statusFilter) return false;
      if (
        q &&
        !`${log.warningId} ${log.incidentId} ${log.warningType} ${log.locationName} ${log.errorMessage || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allLogs, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-page-title text-content">Warning Execution Logs</h2>
        <p className="mt-1 text-body text-content-muted">
          WARNING LOGS audit trail (warning_id, incident_id FK, warning_type, triggered_at, execution_status, error_message).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label="Total warning logs"
          value={allLogs.length}
          icon={<Volume2 className="h-5 w-5" aria-hidden="true" />}
          hint="Linked 0* to INCIDENT records"
        />
        <MetricCard
          label="Played warnings"
          value={playedCount}
          tone="ok"
          icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
          hint="Audible deterrence confirmed"
        />
        <MetricCard
          label="Failed executions"
          value={failedCount}
          tone="danger"
          icon={<VolumeX className="h-5 w-5" aria-hidden="true" />}
          hint="Speaker controller errors logged"
        />
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title="WARNING LOGS Audit Table"
          subtitle={`${filtered.length} of ${allLogs.length} execution records`}
          icon={<Volume2 className="h-5 w-5" aria-hidden="true" />}
        />

        <FilterBar
          onClear={() => {
            setSearch('');
            setStatusFilter('all');
          }}
        >
          <SearchInput
            id="wlog-search"
            label="Search"
            value={search}
            onChange={setSearch}
            placeholder="Warning ID, incident ID, location"
          />
          <SelectFilter
            id="wlog-status"
            label="Execution status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={STATUS_OPTIONS}
          />
        </FilterBar>

        {filtered.length === 0 ? (
          <EmptyState
            title="No warning logs match these filters"
            description="Clear the filters or trigger an event in Live Monitoring."
          />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[820px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="table-head px-6 py-3">Warning ID (PK)</th>
                  <th scope="col" className="table-head px-4 py-3">Incident ID (FK)</th>
                  <th scope="col" className="table-head px-4 py-3">Warning Type</th>
                  <th scope="col" className="table-head px-4 py-3">Triggered At (IST)</th>
                  <th scope="col" className="table-head px-4 py-3">Execution Status</th>
                  <th scope="col" className="table-head px-4 py-3">Error Message</th>
                  <th scope="col" className="table-head px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((log) => (
                  <tr key={log.warningId} className="transition-colors hover:bg-elevated/45">
                    <td className="px-6 py-3.5 font-[var(--font-mono)] text-body font-medium text-content tnum">
                      {log.warningId}
                    </td>
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/incidents/${log.incidentId}`}
                        className="font-[var(--font-mono)] text-meta font-medium text-accent hover:underline tnum"
                      >
                        {log.incidentId}
                      </Link>
                      <span className="mt-0.5 block text-[11px] text-content-muted">
                        {patternShortLabel(log.detectionPattern)} · {log.locationName}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-meta text-content-secondary">{log.warningType}</td>
                    <td className="px-4 py-3.5 text-meta text-content-secondary tnum">
                      {formatDateTime(log.triggeredAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <WarningStatusBadge status={log.executionStatus} />
                        <ReviewStatusBadge status={log.reviewStatus} />
                      </div>
                    </td>
                    <td className="max-w-xs px-4 py-3.5 text-meta text-content-muted">
                      {log.errorMessage ? <span className="text-alert">{log.errorMessage}</span> : '—'}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Link
                        to={`/incidents/${log.incidentId}`}
                        className="inline-flex items-center gap-1 text-meta font-medium text-accent hover:underline"
                      >
                        View Incident
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
