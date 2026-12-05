import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle,
  ClipboardCheck,
  Package,
  Plus,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { toast } from '@/components/ui/Toast';
import {
  ASSET_DEPARTMENTS,
  ASSET_MOVEMENT_TYPE_LABELS,
  cancelAssetPass,
  createAssetPass,
  formatAssetItemsSummary,
  isAssetPassOverdue,
  listAssetPasses,
  supervisorConfirmAssetReturn,
  type AssetItemEntry,
  type AssetMovementType,
  type AssetPass,
} from '@/services/assets';
import type { SupervisorHodOffice } from '@/services/shiftOfficer';
import { validateKenyanPlate } from '@/utils/helpers';

const dateTimeFormat = new Intl.DateTimeFormat('en-KE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Nairobi',
});

const dateOnlyFormat = new Intl.DateTimeFormat('en-KE', {
  dateStyle: 'medium',
  timeZone: 'Africa/Nairobi',
});

interface ItemDraft {
  description: string;
  quantity: string;
  serialNo: string;
  notes: string;
}

const emptyItemDraft = (): ItemDraft => ({
  description: '',
  quantity: '1',
  serialNo: '',
  notes: '',
});

function defaultDepartmentForHod(hodOffice: SupervisorHodOffice | ''): string {
  switch (hodOffice) {
    case 'HOD-kitchen':
      return 'Kitchen';
    case 'HOD-restaurant':
      return 'Restaurant';
    case 'HOD-banqueting':
      return 'Banqueting';
    case 'HOD-store':
      return 'Store';
    case 'HOD-security':
      return 'Security';
    case 'HOD-housekeeping':
      return 'Housekeeping';
    case 'HOD-front office':
      return 'Front Office';
    case 'Admin Office':
      return 'Admin Office';
    default:
      return '';
  }
}

interface SupervisorAssetPassesProps {
  hodOffice: SupervisorHodOffice | '';
  authoriserName: string;
  onRequireHod: () => void;
}

export function SupervisorAssetPasses({
  hodOffice,
  authoriserName,
  onRequireHod,
}: SupervisorAssetPassesProps) {
  const queryClient = useQueryClient();
  const [queueFilter, setQueueFilter] = useState<'active' | 'returned' | 'incoming' | 'history'>('active');

  const [movementType, setMovementType] = useState<AssetMovementType>('repair');
  const [isReturnable, setIsReturnable] = useState(true);
  const [expectedReturnDate, setExpectedReturnDate] = useState('');
  const [issuingDepartment, setIssuingDepartment] = useState('');
  const [departmentTouched, setDepartmentTouched] = useState(false);

  const effectiveIssuingDept = departmentTouched
    ? issuingDepartment
    : (defaultDepartmentForHod(hodOffice) || issuingDepartment);
  const [organizationCompany, setOrganizationCompany] = useState('');
  const [vehicleRegNo, setVehicleRegNo] = useState('');
  const [requesteeName, setRequesteeName] = useState('');
  const [requesteeIdNo, setRequesteeIdNo] = useState('');
  const [requesteeTel, setRequesteeTel] = useState('');
  const [items, setItems] = useState<ItemDraft[]>([emptyItemDraft()]);
  const [formError, setFormError] = useState('');

  // Confirm return modal state
  const [confirmPass, setConfirmPass] = useState<AssetPass | null>(null);
  const [receivedByName, setReceivedByName] = useState('');
  const [returnRemarks, setReturnRemarks] = useState('');

  // Cancel modal state
  const [cancelPassTarget, setCancelPassTarget] = useState<AssetPass | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');

  const passesQuery = useQuery({
    queryKey: ['asset-passes'],
    queryFn: listAssetPasses,
  });

  const invalidateAssetQueries = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['asset-passes'] }),
      queryClient.invalidateQueries({ queryKey: ['manager'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: createAssetPass,
    onSuccess: async () => {
      await invalidateAssetQueries();
      setOrganizationCompany('');
      setVehicleRegNo('');
      setRequesteeName('');
      setRequesteeIdNo('');
      setRequesteeTel('');
      setExpectedReturnDate('');
      setItems([emptyItemDraft()]);
      setFormError('');
      toast.success('Asset pass authorised', 'Gate Security can now verify and release the items.');
    },
    onError: (error) => {
      setFormError(error instanceof Error ? error.message : 'Could not create asset pass.');
    },
  });

  const confirmReturnMutation = useMutation({
    mutationFn: supervisorConfirmAssetReturn,
    onSuccess: async () => {
      await invalidateAssetQueries();
      setConfirmPass(null);
      setReceivedByName('');
      setReturnRemarks('');
      toast.success('Return receipt confirmed', 'The asset pass is now closed.');
    },
    onError: (error) => {
      toast.error('Confirmation failed', error instanceof Error ? error.message : 'Please try again.');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ passId, reason }: { passId: string; reason: string }) => cancelAssetPass(passId, reason),
    onSuccess: async () => {
      await invalidateAssetQueries();
      setCancelPassTarget(null);
      setCancelReason('');
      setCancelError('');
      toast.success('Pass cancelled', 'The outgoing asset pass has been cancelled.');
    },
    onError: (error) => {
      toast.error('Cancellation failed', error instanceof Error ? error.message : 'Please try again.');
    },
  });

  const handleMovementTypeChange = (nextType: AssetMovementType) => {
    setMovementType(nextType);
    if (nextType === 'disposal') {
      setIsReturnable(false);
    } else if (nextType === 'repair' || nextType === 'hiring') {
      setIsReturnable(true);
    }
  };

  const updateItemRow = (index: number, patch: Partial<ItemDraft>) => {
    setItems((current) => current.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  };

  const handleCreatePass = () => {
    setFormError('');
    if (!hodOffice) {
      onRequireHod();
      setFormError('Select your active HOD / Supervisor office at the top before authorising an asset pass.');
      return;
    }

    const effectiveDept = effectiveIssuingDept;
    if (!effectiveDept) {
      setFormError('Select the issuing hotel department.');
      return;
    }
    if (!organizationCompany.trim()) {
      setFormError('Enter the organization or vendor company name.');
      return;
    }
    if (!requesteeName.trim() || !requesteeIdNo.trim()) {
      setFormError('Enter the requestee / bearer full name and ID / Passport number.');
      return;
    }

    let formattedPlate: string | null = null;
    if (vehicleRegNo.trim()) {
      const check = validateKenyanPlate(vehicleRegNo);
      formattedPlate = check.isValid ? check.normalized : vehicleRegNo.trim().toUpperCase();
    }

    const parsedItems: AssetItemEntry[] = [];
    for (const row of items) {
      const desc = row.description.trim();
      if (!desc) continue;
      const qty = Number.parseInt(row.quantity, 10);
      if (!Number.isInteger(qty) || qty < 1) {
        setFormError(`Quantity for "${desc}" must be at least 1.`);
        return;
      }
      parsedItems.push({
        description: desc,
        quantity: qty,
        serialNo: row.serialNo.trim() || null,
        notes: row.notes.trim() || null,
      });
    }

    if (parsedItems.length === 0) {
      setFormError('Add at least one hotel asset item description.');
      return;
    }

    const effectiveReturnable = movementType === 'disposal' ? false : isReturnable;
    createMutation.mutate({
      movementType,
      isReturnable: effectiveReturnable,
      organizationCompany: organizationCompany.trim(),
      vehicleRegNo: formattedPlate,
      requesteeName: requesteeName.trim(),
      requesteeIdNo: requesteeIdNo.trim(),
      requesteeTel: requesteeTel.trim() || null,
      issuingDepartment: effectiveDept,
      expectedReturnDate: effectiveReturnable && expectedReturnDate ? expectedReturnDate : null,
      authorisedHod: hodOffice,
      items: parsedItems,
    });
  };

  const handleOpenConfirmModal = (pass: AssetPass) => {
    if (!hodOffice) {
      onRequireHod();
      return;
    }
    setConfirmPass(pass);
    setReceivedByName('');
    setReturnRemarks('');
  };

  const submitConfirmReturn = () => {
    if (!confirmPass) return;
    if (!hodOffice) {
      onRequireHod();
      return;
    }
    confirmReturnMutation.mutate({
      passId: confirmPass.id,
      receivedHod: hodOffice,
      receivedByName: receivedByName.trim() || null,
      returnRemarks: returnRemarks.trim() || null,
    });
  };

  const submitCancelPass = () => {
    if (!cancelPassTarget) return;
    const reason = cancelReason.trim();
    if (!reason) {
      setCancelError('Provide a reason for cancelling this asset pass.');
      return;
    }
    cancelMutation.mutate({ passId: cancelPassTarget.id, reason });
  };

  const allPasses = passesQuery.data ?? [];
  const awaitingGate = allPasses.filter((p) => p.direction === 'outgoing' && p.status === 'authorised');
  const outsidePremises = allPasses.filter((p) => p.direction === 'outgoing' && p.status === 'checked_out');
  const returnedAtGate = allPasses.filter((p) => p.direction === 'outgoing' && p.status === 'returned_at_gate');
  const incomingInside = allPasses.filter((p) => p.direction === 'incoming' && p.status === 'checked_in');
  const historyPasses = allPasses.filter((p) => ['completed', 'exited', 'cancelled'].includes(p.status));

  const visibleList =
    queueFilter === 'active'
      ? [...awaitingGate, ...outsidePremises]
      : queueFilter === 'returned'
        ? returnedAtGate
        : queueFilter === 'incoming'
          ? incomingInside
          : historyPasses;

  return (
    <div className="grid gap-3 xl:grid-cols-12">
      {/* Left: Property Removal / Request Form */}
      <Card className="xl:col-span-5">
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold">Property Removal / Request Pass</h2>
              <p className="text-xs text-text-muted">Authorise hotel assets leaving for repair, hire, or disposal</p>
            </div>
            <Badge variant="primary">Outgoing Asset</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="Movement type"
              value={movementType}
              onChange={(event) => handleMovementTypeChange(event.target.value as AssetMovementType)}
              options={[
                { value: 'repair', label: 'Repair' },
                { value: 'hiring', label: 'Hiring' },
                { value: 'request_removal', label: 'Request / Removal' },
                { value: 'disposal', label: 'Disposal (permanent)' },
              ]}
            />
            <Select
              label="Issuing department"
              value={effectiveIssuingDept}
              onChange={(event) => {
                setIssuingDepartment(event.target.value);
                setDepartmentTouched(true);
              }}
              options={ASSET_DEPARTMENTS}
              placeholder="Select department"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted px-3 py-2.5">
            <label className="flex items-center gap-2 text-sm font-medium text-text-primary">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border accent-primary"
                checked={movementType === 'disposal' ? false : isReturnable}
                disabled={movementType === 'disposal'}
                onChange={(event) => setIsReturnable(event.target.checked)}
              />
              <span>Returnable asset (must come back)</span>
            </label>
            {movementType === 'disposal' && (
              <span className="text-xs text-text-muted">Disposal is non-returnable</span>
            )}
          </div>

          {movementType !== 'disposal' && isReturnable && (
            <Input
              label="Expected return date (recommended)"
              type="date"
              value={expectedReturnDate}
              onChange={(event) => setExpectedReturnDate(event.target.value)}
            />
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Organization / Company"
              placeholder="e.g. Nakuru ColdTech Ltd"
              value={organizationCompany}
              onChange={(event) => setOrganizationCompany(event.target.value)}
              required
            />
            <Input
              label="Vehicle Reg No. (optional)"
              placeholder="KAA 123A"
              value={vehicleRegNo}
              onChange={(event) => setVehicleRegNo(event.target.value)}
              autoCapitalize="characters"
            />
          </div>

          <div className="space-y-3 rounded-xl border border-border p-3">
            <p className="text-xs font-semibold tracking-wider text-text-muted uppercase">
              Requestee / Bearer Details
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Bearer full name"
                value={requesteeName}
                onChange={(event) => setRequesteeName(event.target.value)}
                required
              />
              <Input
                label="Bearer ID / Passport No."
                value={requesteeIdNo}
                onChange={(event) => setRequesteeIdNo(event.target.value)}
                required
              />
              <Input
                className="sm:col-span-2"
                label="Bearer Tel (optional)"
                type="tel"
                placeholder="+2547XXXXXXXX"
                value={requesteeTel}
                onChange={(event) => setRequesteeTel(event.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold tracking-wider text-text-muted uppercase">
                Items Permitted to Leave
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setItems((current) => [...current, emptyItemDraft()])}
              >
                Add item
              </Button>
            </div>
            <div className="space-y-3">
              {items.map((row, index) => (
                <div key={index} className="space-y-2 rounded-lg border border-border bg-surface-muted p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-text-secondary">Item #{index + 1}</span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setItems((current) => current.filter((_, idx) => idx !== index))}
                        className="rounded p-1 text-text-muted hover:bg-danger/10 hover:text-danger"
                        aria-label={`Remove item ${index + 1}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid gap-2 sm:grid-cols-4">
                    <div className="sm:col-span-3">
                      <Input
                        placeholder="Asset / equipment description"
                        value={row.description}
                        onChange={(event) => updateItemRow(index, { description: event.target.value })}
                      />
                    </div>
                    <Input
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={row.quantity}
                      onChange={(event) => updateItemRow(index, { quantity: event.target.value })}
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Input
                      placeholder="Asset tag / Serial (optional)"
                      value={row.serialNo}
                      onChange={(event) => updateItemRow(index, { serialNo: event.target.value })}
                    />
                    <Input
                      placeholder="Condition / fault note (optional)"
                      value={row.notes}
                      onChange={(event) => updateItemRow(index, { notes: event.target.value })}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-text-secondary">
            <strong>Authorised By:</strong> {authoriserName}
            {hodOffice ? ` · ${hodOffice}` : ' · Select HOD office above'}
          </div>

          {formError && (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-2.5 text-sm text-danger">
              {formError}
            </p>
          )}

          <Button
            className="w-full"
            loading={createMutation.isPending}
            leftIcon={<ClipboardCheck className="h-4 w-4" />}
            onClick={handleCreatePass}
          >
            Create &amp; Authorise Pass
          </Button>
        </CardContent>
      </Card>

      {/* Right: Tracking Queues */}
      <div className="space-y-4 xl:col-span-7">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'active', label: 'Out / Awaiting Gate', count: awaitingGate.length + outsidePremises.length },
            { id: 'returned', label: 'Confirm Return', count: returnedAtGate.length },
            { id: 'incoming', label: 'Vendor Gear Inside', count: incomingInside.length },
            { id: 'history', label: 'Completed / Closed', count: historyPasses.length },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setQueueFilter(tab.id as typeof queueFilter)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                queueFilter === tab.id
                  ? 'border-primary bg-primary text-white shadow-xs'
                  : 'border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                  queueFilter === tab.id ? 'bg-white/20 text-white' : 'bg-surface-hover text-text-secondary'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>

        {passesQuery.error && (
          <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
            Could not load asset passes: {passesQuery.error instanceof Error ? passesQuery.error.message : 'Please retry.'}
          </p>
        )}

        <Card>
          <CardContent className="space-y-3">
            {passesQuery.isPending ? (
              <p className="text-sm text-text-secondary">Loading asset passes…</p>
            ) : visibleList.length === 0 ? (
              <p className="py-6 text-center text-sm text-text-secondary">
                No asset passes in this view.
              </p>
            ) : (
              visibleList.map((pass) => {
                const overdue = isAssetPassOverdue(pass);
                return (
                  <div
                    key={pass.id}
                    className={`space-y-1.5 rounded-lg border p-3 ${
                      overdue
                        ? 'border-danger/40 bg-danger/5'
                        : pass.status === 'returned_at_gate'
                          ? 'border-warning/40 bg-warning/5'
                          : 'border-border bg-surface-muted'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">{pass.pass_number}</span>
                        <Badge variant={pass.direction === 'outgoing' ? 'primary' : 'secondary'}>
                          {pass.direction === 'outgoing' ? (
                            <span className="inline-flex items-center gap-1"><ArrowUpRight className="h-3 w-3" /> Outgoing</span>
                          ) : (
                            <span className="inline-flex items-center gap-1"><ArrowDownLeft className="h-3 w-3" /> Vendor In</span>
                          )}
                        </Badge>
                        <Badge variant="gray">{ASSET_MOVEMENT_TYPE_LABELS[pass.movement_type]}</Badge>
                        {overdue && (
                          <Badge variant="danger" dot>
                            <span className="inline-flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Overdue return</span>
                          </Badge>
                        )}
                      </div>
                      <StatusBadge status={pass.status} />
                    </div>

                    <div>
                      <p className="font-semibold text-text-primary">{formatAssetItemsSummary(pass.items)}</p>
                      <p className="text-sm text-text-secondary">
                        {pass.organization_company} · Dept: {pass.issuing_department}
                        {pass.vehicle_reg_no ? ` · Vehicle: ${pass.vehicle_reg_no}` : ''}
                      </p>
                      <p className="text-xs text-text-muted">
                        Bearer: {pass.requestee_name} (ID: {pass.requestee_id_no})
                        {pass.requestee_tel ? ` · ${pass.requestee_tel}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-muted">
                      {pass.authorised_hod && <span>Authorised: {pass.authorised_hod}</span>}
                      {pass.expected_return_date && (
                        <span>Expected return: {dateOnlyFormat.format(new Date(`${pass.expected_return_date}T12:00:00+03:00`))}</span>
                      )}
                      {pass.security_officer && pass.security_checked_at && (
                        <span>
                          Gate Check: {pass.security_officer} ({dateTimeFormat.format(new Date(pass.security_checked_at))})
                        </span>
                      )}
                      {pass.gate_return_officer && pass.gate_returned_at && (
                        <span>
                          Returned at Gate: {pass.gate_return_officer} ({dateTimeFormat.format(new Date(pass.gate_returned_at))})
                        </span>
                      )}
                      {pass.received_hod && pass.received_at && (
                        <span>
                          Received by: {pass.received_hod}
                          {pass.received_by_name ? ` (${pass.received_by_name})` : ''}
                        </span>
                      )}
                    </div>

                    {pass.gate_return_notes && (
                      <p className="text-xs text-text-secondary">Gate return note: {pass.gate_return_notes}</p>
                    )}
                    {pass.return_remarks && (
                      <p className="text-xs text-success">Department remarks: {pass.return_remarks}</p>
                    )}
                    {pass.cancel_reason && (
                      <p className="text-xs text-danger">Cancelled: {pass.cancel_reason}</p>
                    )}

                    <div className="flex flex-wrap justify-end gap-2 pt-1">
                      {pass.direction === 'outgoing' && pass.status === 'authorised' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          leftIcon={<XCircle className="h-4 w-4 text-danger" />}
                          onClick={() => {
                            setCancelPassTarget(pass);
                            setCancelReason('');
                            setCancelError('');
                          }}
                        >
                          Cancel pass
                        </Button>
                      )}
                      {pass.direction === 'outgoing' && pass.status === 'returned_at_gate' && (
                        <Button
                          size="sm"
                          leftIcon={<CheckCircle className="h-4 w-4" />}
                          onClick={() => handleOpenConfirmModal(pass)}
                        >
                          Confirm Received
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal: Supervisor Final Return Receipt (RECEIVED BY + REMARKS) */}
      <Modal
        isOpen={confirmPass !== null}
        onClose={() => {
          if (!confirmReturnMutation.isPending) setConfirmPass(null);
        }}
        title={confirmPass ? `Confirm Receipt · ${confirmPass.pass_number}` : 'Confirm Receipt'}
        size="md"
        closeOnOverlayClick={!confirmReturnMutation.isPending}
      >
        {confirmPass && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-surface-muted p-3 text-sm">
              <p className="font-medium">{formatAssetItemsSummary(confirmPass.items)}</p>
              <p className="mt-1 text-text-secondary">
                {confirmPass.organization_company} · Returned at gate by {confirmPass.gate_return_officer || 'Security'}
              </p>
              {confirmPass.gate_return_notes && (
                <p className="mt-1 text-xs text-text-muted">Gate condition note: {confirmPass.gate_return_notes}</p>
              )}
            </div>
            <p className="text-xs text-text-muted">
              Receiving Office: <strong>{hodOffice || 'Not selected'}</strong>
            </p>
            <Input
              label="Received by (staff name, optional)"
              placeholder="Name of person receiving item in department"
              value={receivedByName}
              onChange={(event) => setReceivedByName(event.target.value)}
            />
            <Textarea
              label="Remarks (condition of item returned)"
              placeholder="e.g. Repaired and working normally, all accessories intact"
              value={returnRemarks}
              onChange={(event) => setReturnRemarks(event.target.value)}
              rows={3}
            />
            <div className="flex justify-end gap-3">
              <Button variant="ghost" disabled={confirmReturnMutation.isPending} onClick={() => setConfirmPass(null)}>
                Cancel
              </Button>
              <Button
                loading={confirmReturnMutation.isPending}
                leftIcon={<Package className="h-4 w-4" />}
                onClick={submitConfirmReturn}
              >
                Confirm Received
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Cancel Authorised Pass */}
      <Modal
        isOpen={cancelPassTarget !== null}
        onClose={() => {
          if (!cancelMutation.isPending) setCancelPassTarget(null);
        }}
        title={cancelPassTarget ? `Cancel ${cancelPassTarget.pass_number}` : 'Cancel Asset Pass'}
        size="sm"
        closeOnOverlayClick={!cancelMutation.isPending}
      >
        <div className="space-y-4">
          <p className="text-sm text-text-secondary">
            Only passes not yet released at the gate can be cancelled. Provide a reason for the audit log.
          </p>
          <Textarea
            label="Cancellation reason"
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
            error={cancelError}
            required
          />
          <div className="flex justify-end gap-3">
            <Button variant="ghost" disabled={cancelMutation.isPending} onClick={() => setCancelPassTarget(null)}>
              Keep pass
            </Button>
            <Button variant="danger" loading={cancelMutation.isPending} onClick={submitCancelPass}>
              Cancel pass
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function StatusBadge({ status }: { status: AssetPass['status'] }) {
  switch (status) {
    case 'authorised':
      return <Badge variant="primary" dot>Authorised for Gate</Badge>;
    case 'checked_out':
      return <Badge variant="warning" dot>Outside Premises</Badge>;
    case 'returned_at_gate':
      return <Badge variant="warning" dot>Returned at Gate</Badge>;
    case 'completed':
      return <Badge variant="success" dot>Completed</Badge>;
    case 'checked_in':
      return <Badge variant="secondary" dot>Vendor Gear Inside</Badge>;
    case 'exited':
      return <Badge variant="success" dot>Vendor Gear Exited</Badge>;
    case 'cancelled':
      return <Badge variant="danger" dot>Cancelled</Badge>;
  }
}
