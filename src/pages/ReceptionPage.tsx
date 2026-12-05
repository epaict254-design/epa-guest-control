import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Building, CheckCircle, RotateCcw, Users, Watch } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { Select, Textarea } from '@/components/ui/Input';
import { toast } from '@/components/ui/Toast';
import { getSupabaseClient } from '@/lib/supabase/client';
import { useAuthStore } from '@/services/auth';
import {
  RECEPTION_SHIFT_OFFICERS,
  useReceptionistStore,
  type ReceptionShiftOfficer,
} from '@/services/shiftOfficer';
import {
  clearReceptionVisit,
  listPendingReceptionItems,
  listPersonalItemsInCustody,
  listReceptionDevices,
  listReceptionVisits,
  undoReceptionVisitClearance,
} from '@/services/reception';
import { cn } from '@/utils/helpers';

const arrivalTimeFormat = new Intl.DateTimeFormat('en-KE', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Africa/Nairobi',
});

export function ReceptionPage() {
  const queryClient = useQueryClient();
  const { user, profile } = useAuthStore();
  const { receptionist, hydrateForUser, setReceptionist } = useReceptionistStore();
  const receptionistRef = useRef<HTMLSelectElement>(null);
  const [receptionistReminder, setReceptionistReminder] = useState(false);
  const [deviceId, setDeviceId] = useState('');
  const [clearingVisitId, setClearingVisitId] = useState<string | null>(null);
  const [clearReason, setClearReason] = useState('');
  const [clearError, setClearError] = useState('');
  const [savingVisitId, setSavingVisitId] = useState<string | null>(null);
  const devicesQuery = useQuery({
    queryKey: ['reception', 'devices'],
    queryFn: listReceptionDevices,
  });
  const insideQuery = useQuery({
    queryKey: ['reception', 'visitors', 'inside'],
    queryFn: () => listReceptionVisits({ status: 'inside' }),
  });
  const recentQuery = useQuery({
    queryKey: ['reception', 'visitors', 'recent'],
    queryFn: () => listReceptionVisits({ limit: 5 }),
  });
  const pendingItemsQuery = useQuery({
    queryKey: ['reception', 'staff-items', 'pending'],
    queryFn: listPendingReceptionItems,
  });
  const personalItemsQuery = useQuery({
    queryKey: ['reception', 'personal-items', 'in-custody'],
    queryFn: listPersonalItemsInCustody,
  });

  useEffect(() => {
    hydrateForUser(user?.id ?? null);
  }, [hydrateForUser, user?.id]);

  useEffect(() => {
    if (!user) return;
    const client = getSupabaseClient();
    const channel = client
      .channel(`reception-operations-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'visits' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['reception', 'visitors'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_items' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['reception', 'staff-items'] });
        void queryClient.invalidateQueries({ queryKey: ['reception', 'personal-items'] });
      })
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [queryClient, user]);

  const receptionDevices = devicesQuery.data ?? [];
  const selectedDeviceId = deviceId || (receptionDevices.length === 1 ? receptionDevices[0].id : '');
  const selectedDevice = receptionDevices.find((device) => device.id === selectedDeviceId);
  const insideVisitors = insideQuery.data ?? [];
  const expectedAtDesk = insideVisitors.filter((visitor) => !visitor.isResident);
  const elsewhere = insideVisitors.filter((visitor) => visitor.isResident);
  const hasError = [
    insideQuery.error,
    recentQuery.error,
    pendingItemsQuery.error,
    personalItemsQuery.error,
  ].some(Boolean);
  const firstError = [
    insideQuery.error,
    recentQuery.error,
    pendingItemsQuery.error,
    personalItemsQuery.error,
  ].find((error) => error instanceof Error);
  const canClearVisits = profile?.role === 'receptionist' || profile?.role === 'manager';

  const finishClearVisit = async (visitId: string, reason: string | null) => {
    setSavingVisitId(visitId);
    const attributionParts = [
      receptionist ? `Receptionist: ${receptionist}` : null,
      selectedDevice ? `Device: ${selectedDevice.name}` : null,
    ].filter(Boolean);
    const attributionSuffix = attributionParts.length > 0 ? attributionParts.join(' · ') : null;
    const finalReason = reason
      ? (attributionSuffix ? `${reason} (${attributionSuffix})` : reason)
      : attributionSuffix;
    try {
      await clearReceptionVisit(visitId, finalReason);
      await queryClient.invalidateQueries({ queryKey: ['reception', 'visitors'] });
      setClearingVisitId(null);
      setClearReason('');
      setClearError('');
      toast.success('Visitor cleared', 'The visit is now ready for gate release.');
    } catch (error) {
      toast.error('Could not clear visitor', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSavingVisitId(null);
    }
  };

  const handleClearVisit = (visitId: string) => {
    if (!receptionist) {
      setReceptionistReminder(true);
      toast.warning(
        'Select receptionist',
        'Choose Esther, Sarena, Maryann, or Monicah from the Receptionist dropdown above.',
      );
      receptionistRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      receptionistRef.current?.focus();
      return;
    }
    if (profile?.role === 'manager') {
      setClearingVisitId(visitId);
      setClearReason('');
      setClearError('');
      return;
    }
    void finishClearVisit(visitId, null);
  };

  const handleUndoClearance = async (visitId: string) => {
    setSavingVisitId(visitId);
    try {
      await undoReceptionVisitClearance(visitId);
      await queryClient.invalidateQueries({ queryKey: ['reception', 'visitors'] });
      toast.success('Clearance undone', 'The visit is back on the active list.');
    } catch (error) {
      toast.error('Could not undo clearance', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setSavingVisitId(null);
    }
  };

  const submitManagerClearance = () => {
    const reason = clearReason.trim();
    if (!reason) {
      setClearError('A reason is required for a manager override.');
      return;
    }
    if (clearingVisitId) void finishClearVisit(clearingVisitId, reason);
  };

  const stats = [
    { label: 'Expected at Desk', count: expectedAtDesk.length, icon: Users, color: 'text-primary', bg: 'bg-primary/10' },
    { label: 'Elsewhere in Hotel', count: elsewhere.length, icon: Building, color: 'text-secondary', bg: 'bg-secondary/10' },
    { label: 'Pending Staff Items', count: pendingItemsQuery.data ?? 0, icon: AlertTriangle, color: 'text-warning', bg: 'bg-warning/10' },
    { label: 'Personal Items in Custody', count: personalItemsQuery.data ?? 0, icon: Watch, color: 'text-success', bg: 'bg-success/10' },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-text-primary sm:text-2xl">Reception Dashboard</h1>
          <p className="text-sm text-text-secondary">Manage visitor arrivals and monitor active visits</p>
        </div>
        <Badge variant="primary" dot>
          {profile?.displayName || 'Receptionist'}
          {receptionist ? ` · ${receptionist}` : ''}
        </Badge>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <Select
              label="Reception device"
              value={selectedDeviceId}
              onChange={(event) => setDeviceId(event.target.value)}
              options={receptionDevices.map((device) => ({ value: device.id, label: device.name }))}
              placeholder="Select registered reception device"
              disabled={devicesQuery.isPending || receptionDevices.length === 0}
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <Select
              ref={receptionistRef}
              label="Receptionist"
              value={receptionist}
              onChange={(event) => {
                setReceptionist(user?.id ?? null, event.target.value as ReceptionShiftOfficer | '');
                setReceptionistReminder(false);
              }}
              options={RECEPTION_SHIFT_OFFICERS.map((name) => ({ value: name, label: name }))}
              placeholder="Select receptionist"
              className={cn(receptionistReminder && !receptionist && 'border-warning ring-4 ring-warning/20')}
            />
          </div>
          <Badge variant={devicesQuery.isError ? 'danger' : selectedDevice ? 'success' : 'warning'} dot>
            {devicesQuery.isError ? 'Device list unavailable' : selectedDevice ? 'Device connected' : 'Device registration required'}
          </Badge>
          {receptionistReminder && !receptionist && (
            <p role="alert" className="w-full text-sm text-warning">
              Please select the active receptionist (Esther, Sarena, Maryann, or Monicah) before clearing a visitor.
            </p>
          )}
        </CardContent>
      </Card>

      {hasError && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-danger">
          Reception data could not be loaded: {firstError instanceof Error ? firstError.message : 'Please retry or contact an administrator.'}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} className="p-3.5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-text-secondary">{stat.label}</p>
                <p className="text-xl font-bold text-text-primary">
                  {insideQuery.isPending && stat.label.includes('Desk') ? '…' : stat.count}
                </p>
              </div>
              <div className={cn('flex h-10 w-10 items-center justify-center rounded-lg', stat.bg)}>
                <stat.icon className={cn('h-5 w-5', stat.color)} />
              </div>
            </div>
          </Card>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <h2 className="text-[15px] font-semibold">Visitor Clearance Board</h2>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {[
              { title: 'Expected at Desk', visitors: expectedAtDesk },
              { title: 'Elsewhere in Hotel', visitors: elsewhere },
            ].map(({ title, visitors }) => (
              <section key={title} aria-label={title}>
                <h3 className="mb-3 font-medium">{title}</h3>
                {insideQuery.isPending ? (
                  <p className="text-sm text-text-secondary">Loading visitors…</p>
                ) : visitors.length === 0 ? (
                  <p className="text-sm text-text-secondary">No active visitors.</p>
                ) : (
                  <ul className="space-y-2">
                    {visitors.map((visitor) => (
                      <li key={visitor.id} className="flex flex-wrap items-start justify-between gap-2.5 rounded-lg border border-border bg-surface-muted p-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{visitor.fullName}</p>
                          <p className="text-sm text-text-secondary">
                            {visitor.hostName || visitor.purposeId.replace(/_/g, ' ')}
                            {visitor.vehiclePlate ? ` · ${visitor.vehiclePlate}` : ''}
                          </p>
                          <span className="text-xs text-text-secondary">
                            {arrivalTimeFormat.format(visitor.checkedInAt)}
                          </span>
                        </div>
                        {canClearVisits && (
                          <Button
                            size="sm"
                            loading={savingVisitId === visitor.id}
                            disabled={savingVisitId !== null}
                            leftIcon={<CheckCircle className="h-4 w-4" />}
                            onClick={() => handleClearVisit(visitor.id)}
                          >
                            Clear
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <h2 className="text-[15px] font-semibold">Recent Arrivals</h2>
          </CardHeader>
          <CardContent>
            {recentQuery.isPending ? (
              <p className="text-sm text-text-secondary">Loading recent arrivals…</p>
            ) : recentQuery.data?.length ? (
              <ul className="space-y-2">
                {recentQuery.data.map((visitor) => (
                  <li key={visitor.id} className="flex items-center justify-between gap-2.5 rounded-lg border border-border bg-surface-muted p-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{visitor.fullName}</p>
                      <p className="truncate text-sm text-text-secondary">
                        {visitor.hostName || visitor.purposeId.replace(/_/g, ' ')}
                        {visitor.vehiclePlate ? ` · ${visitor.vehiclePlate}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <Badge variant={visitor.status === 'inside' ? 'primary' : visitor.status === 'cleared' ? 'success' : 'gray'} dot>
                        {visitor.status}
                      </Badge>
                      <span className="text-xs text-text-secondary">
                        {arrivalTimeFormat.format(visitor.checkedInAt)}
                      </span>
                    </div>
                    {canClearVisits && visitor.status === 'cleared' && (
                      <Button
                        variant="outline"
                        size="sm"
                        loading={savingVisitId === visitor.id}
                        disabled={savingVisitId !== null}
                        leftIcon={<RotateCcw className="h-4 w-4" />}
                        onClick={() => void handleUndoClearance(visitor.id)}
                      >
                        Undo
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-secondary">No arrival records yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Modal
        isOpen={clearingVisitId !== null}
        onClose={() => {
          if (savingVisitId === null) {
            setClearingVisitId(null);
            setClearReason('');
            setClearError('');
          }
        }}
        title="Manager clearance override"
        size="sm"
        closeOnOverlayClick={savingVisitId === null}
      >
        <div className="space-y-4">
          <p className="text-sm text-text-secondary">
            Record why this visit is being cleared as a manager override.
          </p>
          <Textarea
            label="Override reason"
            value={clearReason}
            onChange={(event) => setClearReason(event.target.value)}
            error={clearError}
            maxLength={500}
            required
          />
          <div className="flex justify-end gap-3">
            <Button
              variant="ghost"
              disabled={savingVisitId !== null}
              onClick={() => setClearingVisitId(null)}
            >
              Cancel
            </Button>
            <Button
              loading={clearingVisitId !== null && savingVisitId === clearingVisitId}
              onClick={submitManagerClearance}
            >
              Clear visit
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
