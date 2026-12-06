import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Compass, MapPin, Plus } from 'lucide-react';
import { useAppStore } from '../context/AppStoreContext';
import { useToast } from '../context/ToastContext';
import { errorMsg } from '../services/demoClient';
import { computeLocationStats } from '../utils/analytics';
import { formatCoords, formatDateTime, LOCATIONS } from '../utils/formatters';
import { Badge, Button, Card, CardHeader, EmptyState, MetricCard, Modal } from '../components/ui/Primitives';

export function LocationsPage() {
  const { locations, incidents, addLocation } = useAppStore();
  const toast = useToast();
  const availableLocations = locations.length > 0 ? locations : LOCATIONS;

  const stats = useMemo(
    () => computeLocationStats(availableLocations, incidents),
    [availableLocations, incidents],
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [locationName, setLocationName] = useState('');
  const [latitude, setLatitude] = useState('19.0825');
  const [longitude, setLongitude] = useState('72.8812');
  const [cameraId, setCameraId] = useState('');
  const [zoneName, setZoneName] = useState('');
  const [saving, setSaving] = useState(false);

  const totalPending = stats.reduce((acc, s) => acc + s.pendingCount, 0);
  const totalLinked = stats.reduce((acc, s) => acc + s.totalIncidents, 0);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const latNum = parseFloat(latitude);
    const lngNum = parseFloat(longitude);
    if (!locationName.trim()) {
      toast.push({ variant: 'warning', title: 'Location name is required' });
      return;
    }
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90 || !Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
      toast.push({ variant: 'warning', title: 'Enter valid latitude (-90 to 90) and longitude (-180 to 180)' });
      return;
    }
    setSaving(true);
    try {
      await addLocation({
        locationName: locationName.trim(),
        latitude: Number(latNum.toFixed(4)),
        longitude: Number(lngNum.toFixed(4)),
        cameraId: cameraId.trim() || undefined,
        zoneName: zoneName.trim() || undefined,
      });
      setLocationName('');
      setCameraId('');
      setZoneName('');
      setModalOpen(false);
    } catch (err) {
      toast.push({ variant: 'danger', title: 'Could not add location', description: errorMsg(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-page-title text-content">Monitoring Locations</h2>
          <p className="mt-1 text-body text-content-muted">
            LOCATION directory (location_id, coordinates, created_at) linked 1-to-many with INCIDENT records.
          </p>
        </div>

        <Button onClick={() => setModalOpen(true)} icon={<Plus className="h-4 w-4" aria-hidden="true" />}>
          Register Location
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label="Active locations"
          value={stats.length}
          icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
          hint="Registered LOCATION entities"
        />
        <MetricCard
          label="Linked incidents (0*)"
          value={totalLinked}
          icon={<Compass className="h-5 w-5" aria-hidden="true" />}
          hint="Total incidents across all sites"
        />
        <MetricCard
          label="Pending by site"
          value={totalPending}
          tone="warn"
          icon={<Clock className="h-5 w-5" aria-hidden="true" />}
          hint="Awaiting operator resolution"
        />
      </div>

      <Card className="overflow-hidden">
        <CardHeader
          title="LOCATION Directory"
          subtitle="Primary keys, GPS coordinates, creation timestamps (IST), and linked incident counts"
          icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
        />

        {stats.length === 0 ? (
          <EmptyState title="No locations registered" description="Add a municipal monitoring location to begin tracking." />
        ) : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="table-head px-6 py-3">Location ID (PK)</th>
                  <th scope="col" className="table-head px-4 py-3">Location Name & Zone</th>
                  <th scope="col" className="table-head px-4 py-3">Latitude / Longitude</th>
                  <th scope="col" className="table-head px-4 py-3">Created At (IST)</th>
                  <th scope="col" className="table-head px-4 py-3">Incidents (0*)</th>
                  <th scope="col" className="table-head px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {stats.map(({ location, totalIncidents, pendingCount, resolvedCount }) => (
                  <tr key={location.locationId} className="transition-colors hover:bg-elevated/45">
                    <td className="px-6 py-3.5">
                      <span className="font-[var(--font-mono)] text-body font-semibold text-content tnum">
                        {location.locationId}
                      </span>
                      {location.cameraId ? (
                        <span className="mt-0.5 block font-[var(--font-mono)] text-[11px] text-content-muted">
                          {location.cameraId}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-body font-medium text-content">{location.locationName}</p>
                      {location.zoneName ? (
                        <p className="text-meta text-content-muted">{location.zoneName}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 font-[var(--font-mono)] text-meta text-content-secondary tnum">
                      {formatCoords(location)}
                    </td>
                    <td className="px-4 py-3.5 text-meta text-content-secondary tnum">
                      {formatDateTime(location.createdAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone="info">{totalIncidents} total</Badge>
                        {pendingCount > 0 ? <Badge tone="warn">{pendingCount} pending</Badge> : null}
                        {resolvedCount > 0 ? <Badge tone="ok">{resolvedCount} resolved</Badge> : null}
                      </div>
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <Link
                        to={`/incidents?location=${encodeURIComponent(location.locationId)}`}
                        className="inline-flex items-center gap-1 text-meta font-medium text-accent hover:underline"
                      >
                        View Incidents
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Register Monitoring Location"
        description="Creates a new LOCATION record available across dataset clips and incident logs"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="add-location-form" size="sm" loading={saving}>
              Save Location
            </Button>
          </div>
        }
      >
        <form id="add-location-form" onSubmit={handleAdd} className="space-y-4">
          <div>
            <label htmlFor="loc-name" className="label">Location name</label>
            <input
              id="loc-name"
              type="text"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="e.g. Harbor Freight Loading Bay"
              className="input-base"
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="loc-lat" className="label">Latitude</label>
              <input
                id="loc-lat"
                type="number"
                step="0.0001"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="input-base tnum"
                required
              />
            </div>
            <div>
              <label htmlFor="loc-lng" className="label">Longitude</label>
              <input
                id="loc-lng"
                type="number"
                step="0.0001"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="input-base tnum"
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="loc-cam" className="label">Camera ID (optional)</label>
              <input
                id="loc-cam"
                type="text"
                value={cameraId}
                onChange={(e) => setCameraId(e.target.value)}
                placeholder="CAM-HF-02"
                className="input-base"
              />
            </div>
            <div>
              <label htmlFor="loc-zone" className="label">Enforcement zone (optional)</label>
              <input
                id="loc-zone"
                type="text"
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                placeholder="Ward 5 Freight Zone"
                className="input-base"
              />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
