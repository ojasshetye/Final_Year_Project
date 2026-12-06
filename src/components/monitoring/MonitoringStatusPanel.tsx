import React from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowRight } from 'lucide-react';
import { useAppStore } from '../../context/AppStoreContext';
import { Badge, Card, CardHeader } from '../ui/Primitives';

export function MonitoringStatusPanel({ compact = false }: { compact?: boolean }) {
  const {
    datasetVideos,
    activeVideo,
    monitoringActive,
    playbackStatus,
    warningSystemStatus,
    alertSystemStatus,
  } = useAppStore();

  const hasDataset = datasetVideos.length > 0 && !!activeVideo;

  const rows = [
    {
      label: 'Dataset',
      badge: hasDataset ? (
        <Badge tone="ok" dot>
          Loaded
        </Badge>
      ) : (
        <Badge tone="neutral" dot>
          Not Loaded
        </Badge>
      ),
    },
    {
      label: 'Monitoring',
      badge: monitoringActive ? (
        <Badge tone="ok" dot>
          Active
        </Badge>
      ) : (
        <Badge tone="neutral" dot>
          Inactive
        </Badge>
      ),
    },
    {
      label: 'Playback',
      badge:
        playbackStatus === 'playing' ? (
          <Badge tone="ok" dot>
            Playing
          </Badge>
        ) : playbackStatus === 'paused' ? (
          <Badge tone="warn" dot>
            Paused
          </Badge>
        ) : (
          <Badge tone="neutral" dot>
            Stopped
          </Badge>
        ),
    },
    {
      label: 'AI Detection',
      badge: (
        <Badge tone="warn" dot>
          Annotation Replay
        </Badge>
      ),
    },
    {
      label: 'Warning System',
      badge:
        warningSystemStatus === 'triggered' ? (
          <Badge tone="danger" dot>
            Triggered
          </Badge>
        ) : (
          <Badge tone="ok" dot>
            Standby
          </Badge>
        ),
    },
    {
      label: 'Alert System',
      badge:
        alertSystemStatus === 'alert_generated' ? (
          <Badge tone="danger" dot>
            Alert Generated
          </Badge>
        ) : (
          <Badge tone="ok" dot>
            Ready
          </Badge>
        ),
    },
    {
      label: 'CCTV Connection',
      badge: (
        <Badge tone="neutral" dot>
          Not Connected
        </Badge>
      ),
    },
  ];

  return (
    <Card>
      <CardHeader
        title="Monitoring status"
        subtitle={compact ? 'Dataset Demo Mode status' : 'Real-time dataset demonstration state'}
        icon={<Activity className="h-5 w-5" aria-hidden="true" />}
      />
      <dl className="divide-y divide-line">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3 px-6 py-3">
            <dt className="text-body text-content-secondary">{r.label}</dt>
            <dd className="text-right">{r.badge}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-1 border-t border-line px-6 py-3 text-meta text-content-muted">
        <p>External physical speaker is not connected — warning audio plays via laptop speakers.</p>
        {compact ? (
          <Link
            to="/monitoring"
            className="inline-flex items-center gap-1 pt-1 font-medium text-accent hover:underline"
          >
            Open Live Monitoring
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : !monitoringActive ? (
          <p className="text-content-secondary">
            Click Start Demo to activate timestamp-based event monitoring and laptop speaker alerts.
          </p>
        ) : null}
      </div>
    </Card>
  );
}
