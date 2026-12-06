import React, { useState } from 'react';
import { Bell, Moon, Palette, RotateCcw, Save, Sun, UserRound } from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { errorMsg } from '../services/demoClient';
import { cn, formatDateTime } from '../utils/formatters';
import { Badge, Button, Card, CardHeader, ConfirmDialog, ToggleSwitch } from '../components/ui/Primitives';

export function SettingsPage() {
  const { session, admins, prefs, savePrefs, datasetVideos, demoSessionIncidentIds, resetDemo } = useAppStore();
  const { theme, setTheme } = useTheme();
  const toast = useToast();

  const [draftPrefs, setDraftPrefs] = useState(prefs);
  const [saving, setSaving] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleToggleBrowser = async (next: boolean) => {
    if (next && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {}
    }
    setDraftPrefs((p) => ({ ...p, browserNotifications: next }));
  };

  const handleSavePrefs = async () => {
    setSaving(true);
    try {
      await savePrefs(draftPrefs);
      toast.push({ variant: 'success', title: 'Preferences saved' });
    } catch (err) {
      toast.push({ variant: 'danger', title: 'Could not save preferences', description: errorMsg(err) });
    } finally {
      setSaving(false);
    }
  };

  const admin = session?.admin;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h2 className="text-page-title text-content">Settings</h2>
        <p className="mt-1 text-body text-content-muted">
          Manage console alerts, display appearance, and local demonstration data.
        </p>
      </div>

      <Card>
        <CardHeader
          title="Notification Preferences"
          subtitle="Choose how new dumping alerts are surfaced during monitoring"
          icon={<Bell className="h-5 w-5" aria-hidden="true" />}
        />
        <div className="divide-y divide-line px-6 py-2">
          <ToggleSwitch
            id="pref-dashboard"
            checked={draftPrefs.dashboardNotifications}
            onChange={(checked) => setDraftPrefs((p) => ({ ...p, dashboardNotifications: checked }))}
            label="In-console toast notifications"
            description="Display an immediate banner notification inside CleanWatch AI when an incident triggers."
          />
          <ToggleSwitch
            id="pref-browser"
            checked={draftPrefs.browserNotifications}
            onChange={handleToggleBrowser}
            label="Browser desktop notifications"
            description="Send an OS-level browser alert when permitted by your browser."
          />
          <ToggleSwitch
            id="pref-sound"
            checked={draftPrefs.notificationSound}
            onChange={(checked) => setDraftPrefs((p) => ({ ...p, notificationSound: checked }))}
            label="Operator notification chime"
            description="Play a secondary operator chime in addition to the site warning speaker output."
          />
        </div>
        <div className="flex justify-end border-t border-line px-6 py-3">
          <Button
            onClick={handleSavePrefs}
            loading={saving}
            icon={<Save className="h-4 w-4" aria-hidden="true" />}
          >
            Save Preferences
          </Button>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Appearance"
          subtitle="Select light or dark surface contrast for your control room"
          icon={<Palette className="h-5 w-5" aria-hidden="true" />}
        />
        <div className="grid grid-cols-1 gap-3 p-6 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={cn(
              'flex items-center gap-3 rounded-card border p-4 text-left transition',
              theme === 'dark'
                ? 'border-accent bg-accent/10 shadow-sm'
                : 'border-line hover:bg-elevated/50',
            )}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-[#152038] text-sky-300 ring-1 ring-sky-400/30">
              <Moon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-body font-medium text-content">Night Harbour</p>
              <p className="text-meta text-content-muted">Luminous deep sapphire theme for 24/7 monitoring</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('light')}
            className={cn(
              'flex items-center gap-3 rounded-card border p-4 text-left transition',
              theme === 'light'
                ? 'border-accent bg-accent/10 shadow-sm'
                : 'border-line hover:bg-elevated/50',
            )}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-btn bg-amber-500/15 text-warn ring-1 ring-warn/30">
              <Sun className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-body font-medium text-content">Daylight Contrast</p>
              <p className="text-meta text-content-muted">Crisp ice-mist canvas with deep civic navy rail</p>
            </div>
          </button>
        </div>
      </Card>

      <Card id="profile">
        <CardHeader
          title="Administrator Profile"
          subtitle="Active operator credentials in this browser session"
          icon={<UserRound className="h-5 w-5" aria-hidden="true" />}
        />
        <dl className="divide-y divide-line">
          <div className="flex items-center justify-between gap-4 px-6 py-3">
            <dt className="text-meta text-content-muted">Name</dt>
            <dd className="text-body font-medium text-content">{admin?.name || '—'}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-6 py-3">
            <dt className="text-meta text-content-muted">Email</dt>
            <dd className="text-body text-content-secondary">{admin?.email || '—'}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-6 py-3">
            <dt className="text-meta text-content-muted">Role</dt>
            <dd className="text-body text-content-secondary">{admin?.role || '—'}</dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-6 py-3">
            <dt className="text-meta text-content-muted">Administrator ID</dt>
            <dd className="font-[var(--font-mono)] text-meta text-content-secondary tnum">
              {admin?.adminId || '—'}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-6 py-3">
            <dt className="text-meta text-content-muted">Account status (is_active)</dt>
            <dd>
              <Badge tone={admin?.isActive ? 'ok' : 'danger'}>{admin?.isActive ? 'Active' : 'Inactive'}</Badge>
            </dd>
          </div>
          <div className="flex items-center justify-between gap-4 px-6 py-3">
            <dt className="text-meta text-content-muted">Account created</dt>
            <dd className="text-meta text-content-secondary tnum">
              {admin?.createdAt ? formatDateTime(admin.createdAt) : '—'}
            </dd>
          </div>
        </dl>
      </Card>

      {admins.length > 0 ? (
        <Card className="overflow-hidden">
          <CardHeader
            title="Registered Administrators (ADMIN)"
            subtitle="Accounts authorized to review incidents (reviewed_by) and acknowledge alerts (read_by)"
            icon={<UserRound className="h-5 w-5" aria-hidden="true" />}
          />
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[620px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="table-head px-6 py-3">Admin ID (PK)</th>
                  <th scope="col" className="table-head px-4 py-3">Name</th>
                  <th scope="col" className="table-head px-4 py-3">Email</th>
                  <th scope="col" className="table-head px-4 py-3">Status</th>
                  <th scope="col" className="table-head px-6 py-3">Created At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {admins.map((a) => (
                  <tr key={a.adminId} className="hover:bg-elevated/40">
                    <td className="px-6 py-3 font-[var(--font-mono)] text-meta font-semibold text-content tnum">
                      {a.adminId}
                    </td>
                    <td className="px-4 py-3 text-body text-content">{a.name}</td>
                    <td className="px-4 py-3 text-meta text-content-secondary">{a.email}</td>
                    <td className="px-4 py-3">
                      <Badge tone={a.isActive ? 'ok' : 'danger'}>{a.isActive ? 'Active' : 'Inactive'}</Badge>
                    </td>
                    <td className="px-6 py-3 text-meta text-content-muted tnum">{formatDateTime(a.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <Card>
        <CardHeader
          title="Dataset & Demo Storage"
          subtitle="Manage locally stored dataset videos and session-triggered incidents"
          icon={<RotateCcw className="h-5 w-5" aria-hidden="true" />}
        />
        <div className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-body text-content">
              {datasetVideos.length} dataset video{datasetVideos.length === 1 ? '' : 's'} loaded ·{' '}
              {demoSessionIncidentIds.length} demo incident{demoSessionIncidentIds.length === 1 ? '' : 's'} generated
            </p>
            <p className="text-meta text-content-muted">
              Resetting the demo session clears triggered flags and session incidents while keeping your uploaded library intact.
            </p>
          </div>
          <Button
            variant="danger"
            onClick={() => setConfirmReset(true)}
            icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
          >
            Reset Demo Session
          </Button>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmReset}
        destructive
        title="Reset current demo session?"
        description="This will stop active playback, reset event triggers, and remove incidents generated during this demo session."
        confirmLabel="Reset Demo Session"
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          resetDemo();
          setConfirmReset(false);
        }}
      />
    </div>
  );
}
