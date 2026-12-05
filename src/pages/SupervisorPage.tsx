import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle, Clock, PackageCheck, Truck, XCircle } from 'lucide-react';
import { SupervisorAssetPasses } from '@/components/SupervisorAssetPasses';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Tabs, TabPanel } from '@/components/ui/Tabs';
import { toast } from '@/components/ui/Toast';
import { useAuthStore } from '@/services/auth';
import { listAssetPasses } from '@/services/assets';
import {
  SUPERVISOR_HOD_OFFICES,
  useSupervisorHodStore,
  type SupervisorHodOffice,
} from '@/services/shiftOfficer';
import {
  listSupervisorIssuedItems,
  reviewIssuedItem,
  type IssuedItemStatus,
  type SupervisorIssuedItem,
} from '@/services/supervisor';
import { cn } from '@/utils/helpers';

const requestedAtFormat = new Intl.DateTimeFormat('en-KE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Nairobi',
});

export function SupervisorPage() {
  const queryClient = useQueryClient();
  const { user, profile } = useAuthStore();
  const { hodOffice, hydrateForUser, setHodOffice } = useSupervisorHodStore();
  const hodSelectRef = useRef<HTMLSelectElement>(null);
  const [hodReminder, setHodReminder] = useState(false);

  const [sectionTab, setSectionTab] = useState<'assets' | 'staff'>('assets');
  const [activeTab, setActiveTab] = useState<IssuedItemStatus>('pending');
  const [rejectItem, setRejectItem] = useState<SupervisorIssuedItem | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [reasonError, setReasonError] = useState('');

  useEffect(() => {
    hydrateForUser(user?.id ?? null);
  }, [hydrateForUser, user?.id]);

  const itemsQuery = useQuery({
    queryKey: ['supervisor', 'issued-items'],
    queryFn: listSupervisorIssuedItems,
  });

  const assetPassesQuery = useQuery({
    queryKey: ['asset-passes'],
    queryFn: listAssetPasses,
  });

  const promptForHod = () => {
    setHodReminder(true);
    toast.warning(
      'Select HOD / Supervisor office',
      'Choose your HOD office from the dropdown above before authorising or confirming.',
    );
    hodSelectRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    hodSelectRef.current?.focus();
  };

  const reviewMutation = useMutation({
    mutationFn: ({ item, decision, reason }: {
      item: SupervisorIssuedItem;
      decision: 'authorised' | 'rejected';
      reason: string | null;
    }) => reviewIssuedItem(item.id, decision, reason),
    onSuccess: async (_data, variables) => {
      await queryClient.invalidateQueries({ queryKey: ['supervisor', 'issued-items'] });
      await queryClient.invalidateQueries({ queryKey: ['gate', 'staff-items'] });
      await queryClient.invalidateQueries({ queryKey: ['reception', 'staff-items'] });
      setRejectItem(null);
      setRejectionReason('');
      setReasonError('');
      toast.success(
        variables.decision === 'authorised' ? 'Request authorised' : 'Request rejected',
        'The staff item request has been updated.',
      );
    },
    onError: (error) => toast.error('Review failed', error instanceof Error ? error.message : 'Please try again.'),
  });

  const items = itemsQuery.data ?? [];
  const tabItems = items.filter((item) => item.status === activeTab);
  const pendingStaffCount = items.filter((item) => item.status === 'pending').length;

  const assetPasses = assetPassesQuery.data ?? [];
  const actionAssetCount = assetPasses.filter(
    (pass) => pass.direction === 'outgoing' && ['authorised', 'checked_out', 'returned_at_gate'].includes(pass.status),
  ).length;

  const submitRejection = () => {
    const reason = rejectionReason.trim();
    if (!reason) {
      setReasonError('A reason is required when rejecting a request.');
      return;
    }
    if (rejectItem) reviewMutation.mutate({ item: rejectItem, decision: 'rejected', reason });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-text-primary sm:text-2xl">Supervisor Dashboard</h1>
          <p className="text-sm text-text-secondary">
            Authorise hotel asset movements (repair, hiring, disposal) and review staff-issued items
          </p>
        </div>
        <Badge variant="secondary" dot>
          {profile?.displayName || 'Supervisor'}
          {hodOffice ? ` · ${hodOffice}` : ''}
        </Badge>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="min-w-[240px] max-w-md flex-1">
            <Select
              ref={hodSelectRef}
              label="Active Supervisor / HOD Office"
              value={hodOffice}
              onChange={(event) => {
                setHodOffice(user?.id ?? null, event.target.value as SupervisorHodOffice | '');
                setHodReminder(false);
              }}
              options={SUPERVISOR_HOD_OFFICES.map((office) => ({ value: office, label: office }))}
              placeholder="Select HOD / Supervisor office"
              className={cn(hodReminder && !hodOffice && 'border-warning ring-4 ring-warning/20')}
            />
          </div>
          <Badge variant={hodOffice ? 'success' : 'warning'} dot>
            {hodOffice ? `${hodOffice} active` : 'Select HOD office'}
          </Badge>
          {hodReminder && !hodOffice && (
            <p role="alert" className="w-full text-sm text-warning">
              Please select your HOD / Supervisor office above before authorising asset passes or confirming returns.
            </p>
          )}
        </CardContent>
      </Card>

      <Tabs
        variant="pills"
        tabs={[
          {
            id: 'assets',
            label: 'Hotel Asset Passes',
            icon: <Truck className="h-4 w-4" />,
            count: actionAssetCount,
          },
          {
            id: 'staff',
            label: 'Staff Item Approvals',
            icon: <PackageCheck className="h-4 w-4" />,
            count: pendingStaffCount,
          },
        ]}
        activeTab={sectionTab}
        onChange={(tab) => setSectionTab(tab as 'assets' | 'staff')}
      />

      {sectionTab === 'assets' && (
        <SupervisorAssetPasses
          hodOffice={hodOffice}
          authoriserName={profile?.displayName || 'Supervisor'}
          onRequireHod={promptForHod}
        />
      )}

      {sectionTab === 'staff' && (
        <div className="space-y-4">
          {itemsQuery.error && (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-danger">
              Could not load item requests: {itemsQuery.error instanceof Error ? itemsQuery.error.message : 'Please retry.'}
            </p>
          )}

          <Tabs
            tabs={[
              { id: 'pending', label: 'Pending', icon: <Clock className="h-4 w-4" />, count: pendingStaffCount },
              {
                id: 'authorised',
                label: 'Authorised',
                icon: <CheckCircle className="h-4 w-4" />,
                count: items.filter((item) => item.status === 'authorised').length,
              },
              {
                id: 'rejected',
                label: 'Rejected',
                icon: <XCircle className="h-4 w-4" />,
                count: items.filter((item) => item.status === 'rejected').length,
              },
            ]}
            activeTab={activeTab}
            onChange={(tab) => setActiveTab(tab as IssuedItemStatus)}
          />

          <TabPanel id={activeTab} activeTab={activeTab}>
            <Card>
              <CardContent>
                {itemsQuery.isPending ? (
                  <p className="text-sm text-text-secondary">Loading requests…</p>
                ) : tabItems.length === 0 ? (
                  <p className="text-sm text-text-secondary">No {activeTab} item requests.</p>
                ) : (
                  <ul className="divide-y divide-border">
                    {tabItems.map((item) => (
                      <li key={item.id} className="flex flex-col justify-between gap-3 py-3 sm:flex-row sm:items-center">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold">{item.description}</p>
                            <Badge variant={item.status === 'pending' ? 'warning' : item.status === 'authorised' ? 'success' : 'danger'} dot>
                              {item.status}
                            </Badge>
                          </div>
                          <p className="mt-1 text-sm text-text-secondary">
                            {item.staff_name} · {item.department} · Qty {item.quantity}
                          </p>
                          {item.reason && <p className="mt-1 text-sm text-text-muted">Purpose: {item.reason}</p>}
                          {item.status_reason && <p className="mt-1 text-sm text-danger">Decision note: {item.status_reason}</p>}
                          <p className="mt-1 text-xs text-text-muted">{requestedAtFormat.format(new Date(item.created_at))}</p>
                        </div>
                        {item.status === 'pending' && (
                          <div className="flex shrink-0 gap-2">
                            <Button
                              size="sm"
                              leftIcon={<CheckCircle className="h-4 w-4" />}
                              loading={reviewMutation.isPending && reviewMutation.variables?.item.id === item.id}
                              disabled={reviewMutation.isPending}
                              onClick={() => reviewMutation.mutate({ item, decision: 'authorised', reason: null })}
                            >
                              Authorise
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              leftIcon={<XCircle className="h-4 w-4" />}
                              disabled={reviewMutation.isPending}
                              onClick={() => {
                                setRejectItem(item);
                                setRejectionReason('');
                                setReasonError('');
                              }}
                            >
                              Reject
                            </Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabPanel>
        </div>
      )}

      <Modal
        isOpen={rejectItem !== null}
        onClose={() => {
          if (!reviewMutation.isPending) setRejectItem(null);
        }}
        title="Reject item request"
        size="sm"
        closeOnOverlayClick={!reviewMutation.isPending}
      >
        <div className="space-y-4">
          <p className="text-sm text-text-secondary">
            Provide a clear reason. It will be recorded with this request.
          </p>
          <Textarea
            label="Rejection reason"
            value={rejectionReason}
            onChange={(event) => setRejectionReason(event.target.value)}
            error={reasonError}
            maxLength={500}
            required
          />
          <div className="flex justify-end gap-3">
            <Button variant="ghost" disabled={reviewMutation.isPending} onClick={() => setRejectItem(null)}>
              Cancel
            </Button>
            <Button variant="danger" loading={reviewMutation.isPending} onClick={submitRejection}>
              Reject request
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
