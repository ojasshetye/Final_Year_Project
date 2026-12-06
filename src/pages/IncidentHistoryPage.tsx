import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, FileDown } from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import { useToast } from '../context/ToastContext';
import type { ReviewSection } from '../types';
import { computeReviewSectionCounts, filterIncidents } from '../utils/analytics';
import {
  downloadCsv,
  formatDateTime,
  patternLabel,
  reviewStatusLabel,
  toLocalYMD,
  verdictLabel,
  warningStatusLabel,
} from '../utils/formatters';
import {
  DateInput,
  FilterBar,
  PATTERN_OPTIONS,
  REVIEW_OPTIONS,
  SearchInput,
  SelectFilter,
} from '../components/incidents/FilterControls';
import { IncidentsTable } from '../components/incidents/IncidentsTable';
import { ReviewSectionTabs } from '../components/incidents/ReviewControls';
import { Button, Card } from '../components/ui/Primitives';

const PAGE_SIZE = 10;

export function IncidentHistoryPage() {
  const { incidents, status, error, refresh } = useAppStore();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialLoc = searchParams.get('location') || '';

  const [search, setSearch] = useState(initialLoc);
  const [pattern, setPattern] = useState('all');
  const [section, setSection] = useState<ReviewSection>('all');
  const [reviewStatus, setReviewStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const locParam = searchParams.get('location');
    if (locParam) {
      setSearch(locParam);
      setPage(1);
    }
  }, [searchParams]);

  const sectionCounts = useMemo(() => computeReviewSectionCounts(incidents), [incidents]);

  const filtered = useMemo(() => {
    return filterIncidents(incidents, { search, pattern, section, reviewStatus, from, to }).sort(
      (a, b) => new Date(b.detectedAt).getTime() - new Date(a.detectedAt).getTime(),
    );
  }, [incidents, search, pattern, section, reviewStatus, from, to]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const clear = () => {
    setSearch('');
    setPattern('all');
    setSection('all');
    setReviewStatus('all');
    setFrom('');
    setTo('');
    setPage(1);
    if (searchParams.has('location')) {
      setSearchParams({});
    }
  };

  const handleExport = () => {
    if (!filtered.length) return;
    downloadCsv(
      `cleanwatch-incidents-${toLocalYMD(new Date().toISOString())}.csv`,
      filtered.map((inc) => ({
        IncidentID: inc.id,
        DetectedAt: formatDateTime(inc.detectedAt),
        DetectionPattern: patternLabel(inc.detectionPattern),
        Location: inc.location?.locationName || '',
        LocationID: inc.location?.locationId || '',
        WarningOutcome: warningStatusLabel(inc.warningStatus),
        VerificationVerdict: verdictLabel(inc.reviewStatus, inc.detectionVerdict),
        ReviewStatus: reviewStatusLabel(inc.reviewStatus),
        ReviewedBy: inc.reviewedBy || '',
        DatasetVideo: inc.datasetVideoName || '',
        ReviewNote: inc.reviewNote || '',
      })),
    );
    toast.push({
      variant: 'success',
      title: 'Incident CSV downloaded',
      description: `Exported ${filtered.length} filtered incident record${filtered.length === 1 ? '' : 's'}.`,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-page-title text-content">Incident History</h2>
          <p className="mt-1 text-body text-content-muted">
            Full audit log of suspected illegal dumping events, warning outcomes, and review status.
          </p>
        </div>

        <Button
          variant="secondary"
          onClick={handleExport}
          disabled={!filtered.length}
          icon={<FileDown className="h-4 w-4" aria-hidden="true" />}
        >
          Download CSV
        </Button>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-line bg-canvas/30 px-6 py-3.5">
          <ReviewSectionTabs
            value={section}
            counts={sectionCounts}
            onChange={(next) => {
              setSection(next);
              setPage(1);
            }}
          />
        </div>
        <FilterBar onClear={clear}>
          <SearchInput
            id="hist-search"
            label="Search"
            value={search}
            onChange={(val) => {
              setSearch(val);
              setPage(1);
            }}
            placeholder="Incident ID, location, video"
          />
          <SelectFilter
            id="hist-pattern"
            label="Detection type"
            value={pattern}
            onChange={(val) => {
              setPattern(val);
              setPage(1);
            }}
            options={PATTERN_OPTIONS}
          />
          <SelectFilter
            id="hist-review"
            label="Review status"
            value={reviewStatus}
            onChange={(val) => {
              setReviewStatus(val);
              setPage(1);
            }}
            options={REVIEW_OPTIONS}
          />
          <DateInput
            id="hist-from"
            label="From"
            value={from}
            onChange={(val) => {
              setFrom(val);
              setPage(1);
            }}
          />
          <DateInput
            id="hist-to"
            label="To"
            value={to}
            onChange={(val) => {
              setTo(val);
              setPage(1);
            }}
          />
        </FilterBar>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-canvas/40 px-6 py-2.5">
          <p className="text-meta text-content-muted tnum">
            {filtered.length} incident{filtered.length === 1 ? '' : 's'} matching filters
          </p>
          <p className="text-meta text-content-muted tnum">
            Page {safePage} of {totalPages}
          </p>
        </div>

        <IncidentsTable
          incidents={pageItems}
          loading={status === 'loading'}
          error={status === 'error' ? error : undefined}
          onRetry={refresh}
          emptyAction={
            incidents.length > 0 ? (
              <Button variant="secondary" size="sm" onClick={clear}>
                Clear filters
              </Button>
            ) : null
          }
        />

        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-line px-6 py-3">
            <Button
              variant="secondary"
              size="sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              icon={<ChevronLeft className="h-4 w-4" aria-hidden="true" />}
            >
              Previous
            </Button>
            <span className="text-meta text-content-muted tnum">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              iconRight={<ChevronRight className="h-4 w-4" aria-hidden="true" />}
            >
              Next
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
