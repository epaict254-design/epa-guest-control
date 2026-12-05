import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle,
  PackagePlus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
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
  formatAssetItemsSummary,
  gateLogAssetReturn,
  gateLogIncomingAsset,
  gateReleaseAssetPass,
  gateReleaseIncomingAsset,
  isAssetPassOverdue,
  listAssetPasses,
  type AssetItemEntry,
  type AssetPass,
} from '@/services/assets';
import type { GateDevice } from '@/services/gate';
import type { GateShiftOfficer } from '@/services/shiftOfficer';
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

interface IncomingItemDraft {
  description: string;
  quantity: string;
  serialNo: string;
  notes: string;
}

const emptyIncomingItem = (): IncomingItemDraft => ({
  description: '',
  quantity: '1',
  serialNo: '',
  notes: '',
});

interface GateAssetMovementProps {
  selectedDevice: GateDevice | undefined;
  shiftOfficer: GateShiftOfficer | '';
  onRequireOfficer: () => void;
}

export function GateAssetMovement({
  selectedDevice,
  shiftOfficer,
  onRequireOfficer,
}: GateAssetMovementProps) {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState<'outgoing' | 'incoming' | 'recent'>('outgoing');

  // Outgoing release modal
  const [releaseTarget, setReleaseTarget] = useState<AssetPass | null>(null);
  const [releaseVehicleReg, setReleaseVehicleReg] = useState('');
  const [releaseTel, setReleaseTel] = useState('');
  const [releaseAcknowledged, setReleaseAcknowledged] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState('');
  const [releaseError, setReleaseError] = useState('');

  // Outgoing return-at-gate modal
  const [returnTarget, setReturnTarget] = useState<AssetPass | null>(null);
  const [returnNotes, setReturnNotes] = useState('');

  // Incoming vendor exit modal
  const [exitTarget, setExitTarget] = useState<AssetPass | null>(null);
  const [exitNotes, setExitNotes] = useState('');

  // Incoming equipment form
  const [inType, setInType] = useState<'hiring' | 'repair' | 'request_removal'>('hiring');
  const [inCompany, setInCompany] = useState('');
  const [inDepartment, setInDepartment] = useState('');
  const [inPlate, setInPlate] = useState('');
  const [inExpectedExit, setInExpectedExit] = useState('');
  const [inBearerName, setInBearerName] = useState('');
  const [inBearerId, setInBearerId] = useState('');
  const [inBearerTel, setInBearerTel] = useState('');
  const [inNotes, setInNotes] = useState('');
  const [inAck, setInAck] = useState(false);
  const [inItems, setInItems] = useState<IncomingItemDraft[]>([emptyIncomingItem()]);
  const [inError, setInError] = useState('');

  const passesQuery = useQuery({
    queryKey: ['asset-passes'],
    queryFn: listAssetPasses,
  });

  const invalidateAssets = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['asset-passes'] }),
      queryClient.invalidateQueries({ queryKey: ['manager'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    ]);
  };

  const releaseMutation = useMutation({
    mutationFn: gateReleaseAssetPass,
    onSuccess: async () => {
      await invalidateAssets();
      const target = releaseTarget;
      setReleaseTarget(null);
      setReleaseError('');
      toast.success(
        'Security check completed',
        target?.is_returnable
          ? `${target.pass_number} released and now tracked as outside premises.`
          : `${target?.pass_number ?? 'Asset pass'} verified and released (non-returnable).`,
      );
    },
    onError: (error) => {
      setReleaseError(error instanceof Error ? error.message : 'Could not release asset pass.');
    },
  });

  const returnMutation = useMutation({
    mutationFn: gateLogAssetReturn,
    onSuccess: async () => {
      await invalidateAssets();
      setReturnTarget(null);
      setReturnNotes('');
      toast.success('Return logged at gate', 'Supervisor has been notified to confirm final department receipt.');
    },
    onError: (error) => {
      toast.error('Could not log return', error instanceof Error ? error.message : 'Please try again.');
    },
  });

  const incomingCreateMutation = useMutation({
    mutationFn: gateLogIncomingAsset,
    onSuccess: async () => {
      await invalidateAssets();
      setInCompany('');
      setInDepartment('');
      setInPlate('');
      setInExpectedExit('');
      setInBearerName('');
      setInBearerId('');
      setInBearerTel('');
      setInNotes('');
      setInAck(false);
      setInItems([emptyIncomingItem()]);
      setInError('');
      toast.success('Vendor / hired equipment logged in', 'Tracked separately so it is not confused with hotel property.');
    },
    onError: (error) => {
      setInError(error instanceof Error ? error.message : 'Could not log incoming equipment.');
    },
  });

  const incomingExitMutation = useMutation({
    mutationFn: gateReleaseIncomingAsset,
    onSuccess: async () => {
      await invalidateAssets();
      setExitTarget(null);
      setExitNotes('');
      toast.success('Vendor equipment signed out', 'External equipment has been marked as exited.');
    },
    onError: (error) => {
      toast.error('Could not sign out vendor equipment', error instanceof Error ? error.message : 'Please try again.');
    },
  });

  const ensureGateReady = (): boolean => {
    if (!shiftOfficer) {
      onRequireOfficer();
      return false;
    }
    if (!selectedDevice) {
      toast.warning('Gate device required', 'Select an active main-gate device above before proceeding.');
      return false;
    }
    return true;
  };

  const openReleaseModal = (pass: AssetPass) => {
    if (!ensureGateReady()) return;
    setReleaseTarget(pass);
    setReleaseVehicleReg(pass.vehicle_reg_no ?? '');
    setReleaseTel(pass.requestee_tel ?? '');
    setReleaseAcknowledged(false);
    setReleaseNotes('');
    setReleaseError('');
  };

  const submitRelease = () => {
    if (!releaseTarget || !ensureGateReady() || !selectedDevice || !shiftOfficer) return;
    if (!releaseAcknowledged) {
      setReleaseError('Confirm bearer verification / acknowledgement before releasing items.');
      return;
    }
    let plate: string | null = null;
    if (releaseVehicleReg.trim()) {
      const check = validateKenyanPlate(releaseVehicleReg);
      plate = check.isValid ? check.normalized : releaseVehicleReg.trim().toUpperCase();
    }
    releaseMutation.mutate({
      passId: releaseTarget.id,
      deviceId: selectedDevice.id,
      securityOfficer: shiftOfficer,
      vehicleRegNo: plate,
      requesteeTel: releaseTel.trim() || null,
      requesteeAcknowledged: releaseAcknowledged,
      securityNotes: releaseNotes.trim() || null,
    });
  };

  const openReturnModal = (pass: AssetPass) => {
    if (!ensureGateReady()) return;
    setReturnTarget(pass);
    setReturnNotes('');
  };

  const submitReturn = () => {
    if (!returnTarget || !ensureGateReady() || !selectedDevice || !shiftOfficer) return;
    returnMutation.mutate({
      passId: returnTarget.id,
      deviceId: selectedDevice.id,
      securityOfficer: shiftOfficer,
      returnNotes: returnNotes.trim() || null,
    });
  };

  const openIncomingExitModal = (pass: AssetPass) => {
    if (!ensureGateReady()) return;
    setExitTarget(pass);
    setExitNotes('');
  };

  const submitIncomingExit = () => {
    if (!exitTarget || !ensureGateReady() || !selectedDevice || !shiftOfficer) return;
    incomingExitMutation.mutate({
      passId: exitTarget.id,
      deviceId: selectedDevice.id,
      securityOfficer: shiftOfficer,
      exitNotes: exitNotes.trim() || null,
    });
  };

  const submitIncomingEquipment = () => {
    setInError('');
    if (!ensureGateReady() || !selectedDevice || !shiftOfficer) {
      setInError('Select an active Gate device and Shift officer above first.');
      return;
    }
    if (!inCompany.trim() || !inDepartment) {
      setInError('Supplier/vendor company and receiving hotel department are required.');
      return;
    }
    if (!inBearerName.trim() || !inBearerId.trim()) {
      setInError('Bearer full name and ID / Passport number are required.');
      return;
    }
    if (!inAck) {
      setInError('Confirm bearer verification / acknowledgement before admitting vendor equipment.');
      return;
    }
    const parsedItems: AssetItemEntry[] = [];
    for (const row of inItems) {
      const desc = row.description.trim();
      if (!desc) continue;
      const qty = Number.parseInt(row.quantity, 10);
      if (!Number.isInteger(qty) || qty < 1) {
        setInError(`Quantity for "${desc}" must be at least 1.`);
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
      setInError('Add at least one incoming equipment item.');
      return;
    }

    let plate: string | null = null;
    if (inPlate.trim()) {
      const check = validateKenyanPlate(inPlate);
      plate = check.isValid ? check.normalized : inPlate.trim().toUpperCase();
    }

    incomingCreateMutation.mutate({
      deviceId: selectedDevice.id,
      movementType: inType,
      organizationCompany: inCompany.trim(),
      vehicleRegNo: plate,
      requesteeName: inBearerName.trim(),
      requesteeIdNo: inBearerId.trim(),
      requesteeTel: inBearerTel.trim() || null,
      requesteeAcknowledged: true,
      issuingDepartment: inDepartment,
      expectedReturnDate: inExpectedExit || null,
      items: parsedItems,
      securityOfficer: shiftOfficer,
      securityNotes: inNotes.trim() || null,
    });
  };

  const passes = passesQuery.data ?? [];
  const awaitingRelease = passes.filter((p) => p.direction === 'outgoing' && p.status === 'authorised');
  const outsidePasses = passes.filter((p) => p.direction === 'outgoing' && p.status === 'checked_out');
  const incomingInside = passes.filter((p) => p.direction === 'incoming' && p.status === 'checked_in');
  const recentPasses = passes
    .filter((p) => ['returned_at_gate', 'completed', 'exited', 'cancelled'].includes(p.status))
    .slice(0, 25);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'outgoing', label: 'Outgoing Passes & Returns', count: awaitingRelease.length + outsidePasses.length },
            { id: 'incoming', label: 'Vendor / Hired-In Gear', count: incomingInside.length },
            { id: 'recent', label: 'Recent Asset Log', count: recentPasses.length },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as typeof subTab)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[13px] font-medium transition-colors ${
                subTab === tab.id
                  ? 'border-primary bg-primary text-white shadow-xs'
                  : 'border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                  subTab === tab.id ? 'bg-white/20 text-white' : 'bg-surface-hover text-text-secondary'
                }`}
              >
                {tab.count}
              </span>
            </button>
          ))}
        </div>
        <p className="text-xs text-text-muted">
          Hotel assets require Supervisor authorisation before leaving the gate.
        </p>
      </div>

      {passesQuery.error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
          Could not load asset passes: {passesQuery.error instanceof Error ? passesQuery.error.message : 'Please retry.'}
        </p>
      )}

      {subTab === 'outgoing' && (
        <div className="grid gap-3 xl:grid-cols-2">
          {/* Authorised Passes Ready for Gate Check */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold">Authorised to Leave Premises</h2>
                  <p className="text-xs text-text-muted">Supervisor-approved passes awaiting physical Security Check</p>
                </div>
                <Badge variant="primary" dot>{awaitingRelease.length} ready</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {passesQuery.isPending ? (
                <p className="text-sm text-text-secondary">Loading authorised passes…</p>
              ) : awaitingRelease.length === 0 ? (
                <p className="py-4 text-sm text-text-secondary">No authorised outgoing asset passes waiting at the gate.</p>
              ) : (
                awaitingRelease.map((pass) => (
                  <div key={pass.id} className="space-y-2 rounded-xl border border-primary/25 bg-primary/5 p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">{pass.pass_number}</span>
                        <Badge variant="gray">{ASSET_MOVEMENT_TYPE_LABELS[pass.movement_type]}</Badge>
                        <Badge variant={pass.is_returnable ? 'warning' : 'secondary'}>
                          {pass.is_returnable ? 'Returnable' : 'Non-returnable'}
                        </Badge>
                      </div>
                      <span className="text-xs text-text-muted">By {pass.authorised_hod || 'Supervisor'}</span>
                    </div>
                    <p className="font-semibold text-text-primary">{formatAssetItemsSummary(pass.items)}</p>
                    <p className="text-sm text-text-secondary">
                      {pass.organization_company} · Dept: {pass.issuing_department}
                      {pass.vehicle_reg_no ? ` · ${pass.vehicle_reg_no}` : ''}
                    </p>
                    <p className="text-xs text-text-muted">
                      Bearer: {pass.requestee_name} (ID: {pass.requestee_id_no})
                      {pass.requestee_tel ? ` · ${pass.requestee_tel}` : ''}
                    </p>
                    <div className="flex justify-end pt-1">
                      <Button
                        size="sm"
                        disabled={!selectedDevice}
                        leftIcon={<ShieldCheck className="h-4 w-4" />}
                        onClick={() => openReleaseModal(pass)}
                      >
                        Security Check &amp; Release
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Checked-out Returnable Assets Currently Outside */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold">Hotel Assets Outside (Awaiting Return)</h2>
                  <p className="text-xs text-text-muted">Log return here when repair or hired-out items arrive back at the gate</p>
                </div>
                <Badge variant="warning" dot>{outsidePasses.length} outside</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {passesQuery.isPending ? (
                <p className="text-sm text-text-secondary">Loading active passes…</p>
              ) : outsidePasses.length === 0 ? (
                <p className="py-4 text-sm text-text-secondary">No hotel assets currently out for repair or hire.</p>
              ) : (
                outsidePasses.map((pass) => {
                  const overdue = isAssetPassOverdue(pass);
                  return (
                    <div
                      key={pass.id}
                      className={`space-y-2 rounded-xl border p-3.5 ${
                        overdue ? 'border-danger/40 bg-danger/5' : 'border-border bg-surface-muted'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-primary">{pass.pass_number}</span>
                          <Badge variant="gray">{ASSET_MOVEMENT_TYPE_LABELS[pass.movement_type]}</Badge>
                          {overdue && (
                            <Badge variant="danger" dot>
                              <span className="inline-flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Overdue</span>
                            </Badge>
                          )}
                        </div>
                        {pass.expected_return_date && (
                          <span className="text-xs text-text-muted">
                            Due: {dateOnlyFormat.format(new Date(`${pass.expected_return_date}T12:00:00+03:00`))}
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-text-primary">{formatAssetItemsSummary(pass.items)}</p>
                      <p className="text-sm text-text-secondary">
                        {pass.organization_company} · Dept: {pass.issuing_department}
                        {pass.vehicle_reg_no ? ` · ${pass.vehicle_reg_no}` : ''}
                      </p>
                      <p className="text-xs text-text-muted">
                        Checked out by {pass.security_officer || 'Gate'}{' '}
                        {pass.security_checked_at ? `on ${dateTimeFormat.format(new Date(pass.security_checked_at))}` : ''}
                      </p>
                      <div className="flex justify-end pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!selectedDevice}
                          leftIcon={<RotateCcw className="h-4 w-4" />}
                          onClick={() => openReturnModal(pass)}
                        >
                          Log Return at Gate
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {subTab === 'incoming' && (
        <div className="grid gap-3 xl:grid-cols-12">
          <Card className="xl:col-span-5">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold">Log Incoming / Hired-In Equipment</h2>
                  <p className="text-xs text-text-muted">Record vendor, hired, or contractor gear entering premises</p>
                </div>
                <Badge variant="secondary">Vendor In</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Select
                  label="Movement category"
                  value={inType}
                  onChange={(event) => setInType(event.target.value as typeof inType)}
                  options={[
                    { value: 'hiring', label: 'Hired-In Equipment' },
                    { value: 'repair', label: 'Contractor / Repair Tools' },
                    { value: 'request_removal', label: 'Other Vendor Property' },
                  ]}
                />
                <Select
                  label="Destination department"
                  value={inDepartment}
                  onChange={(event) => setInDepartment(event.target.value)}
                  options={ASSET_DEPARTMENTS}
                  placeholder="Select hotel department"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Supplier / Organization"
                  placeholder="e.g. Rift Valley Sound Hire"
                  value={inCompany}
                  onChange={(event) => setInCompany(event.target.value)}
                />
                <Input
                  label="Vehicle Reg No. (optional)"
                  placeholder="KAA 123A"
                  value={inPlate}
                  onChange={(event) => setInPlate(event.target.value)}
                  autoCapitalize="characters"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Bearer full name"
                  value={inBearerName}
                  onChange={(event) => setInBearerName(event.target.value)}
                />
                <Input
                  label="Bearer ID / Passport No."
                  value={inBearerId}
                  onChange={(event) => setInBearerId(event.target.value)}
                />
                <Input
                  label="Bearer Tel (optional)"
                  type="tel"
                  placeholder="+2547XXXXXXXX"
                  value={inBearerTel}
                  onChange={(event) => setInBearerTel(event.target.value)}
                />
                <Input
                  label="Expected exit date (optional)"
                  type="date"
                  value={inExpectedExit}
                  onChange={(event) => setInExpectedExit(event.target.value)}
                />
              </div>

              <div className="space-y-2 rounded-xl border border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tracking-wider text-text-muted uppercase">
                    Vendor Equipment Items
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => setInItems((cur) => [...cur, emptyIncomingItem()])}
                  >
                    Add item
                  </Button>
                </div>
                {inItems.map((row, idx) => (
                  <div key={idx} className="space-y-2 rounded-lg border border-border bg-surface-muted p-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-text-muted">Item #{idx + 1}</span>
                      {inItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setInItems((cur) => cur.filter((_, i) => i !== idx))}
                          className="rounded p-1 text-text-muted hover:bg-danger/10 hover:text-danger"
                          aria-label={`Remove item ${idx + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="grid gap-2 sm:grid-cols-4">
                      <div className="sm:col-span-3">
                        <Input
                          placeholder="Equipment description"
                          value={row.description}
                          onChange={(e) =>
                            setInItems((cur) =>
                              cur.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r)),
                            )
                          }
                        />
                      </div>
                      <Input
                        type="number"
                        min="1"
                        placeholder="Qty"
                        value={row.quantity}
                        onChange={(e) =>
                          setInItems((cur) =>
                            cur.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)),
                          )
                        }
                      />
                    </div>
                    <Input
                      placeholder="Serial / asset tag (optional)"
                      value={row.serialNo}
                      onChange={(e) =>
                        setInItems((cur) =>
                          cur.map((r, i) => (i === idx ? { ...r, serialNo: e.target.value } : r)),
                        )
                      }
                    />
                  </div>
                ))}
              </div>

              <Textarea
                label="Security entry notes (optional)"
                value={inNotes}
                onChange={(e) => setInNotes(e.target.value)}
                rows={2}
              />

              <label className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted p-2.5 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 rounded accent-primary"
                  checked={inAck}
                  onChange={(e) => setInAck(e.target.checked)}
                />
                <span>Bearer ID verified &amp; vendor confirmed items belong to supplier/contractor</span>
              </label>

              {inError && <p role="alert" className="text-sm text-danger">{inError}</p>}

              <Button
                className="w-full"
                loading={incomingCreateMutation.isPending}
                disabled={!selectedDevice}
                leftIcon={<PackagePlus className="h-4 w-4" />}
                onClick={submitIncomingEquipment}
              >
                Log Equipment Entry
              </Button>
            </CardContent>
          </Card>

          <Card className="xl:col-span-7">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[15px] font-semibold">Vendor / Hired Equipment Currently Inside</h2>
                  <p className="text-xs text-text-muted">Verify against this list before allowing vendor gear back out</p>
                </div>
                <Badge variant="secondary" dot>{incomingInside.length} inside</Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {passesQuery.isPending ? (
                <p className="text-sm text-text-secondary">Loading vendor equipment…</p>
              ) : incomingInside.length === 0 ? (
                <p className="py-4 text-sm text-text-secondary">No vendor or hired equipment currently signed in.</p>
              ) : (
                incomingInside.map((pass) => {
                  const overdue = isAssetPassOverdue(pass);
                  return (
                    <div
                      key={pass.id}
                      className={`space-y-2 rounded-xl border p-3.5 ${
                        overdue ? 'border-warning/40 bg-warning/5' : 'border-border bg-surface-muted'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-primary">{pass.pass_number}</span>
                          <Badge variant="secondary">
                            <span className="inline-flex items-center gap-1"><ArrowDownLeft className="h-3 w-3" /> Vendor In</span>
                          </Badge>
                          <Badge variant="gray">{ASSET_MOVEMENT_TYPE_LABELS[pass.movement_type]}</Badge>
                        </div>
                        {pass.expected_return_date && (
                          <span className="text-xs text-text-muted">
                            Exit due: {dateOnlyFormat.format(new Date(`${pass.expected_return_date}T12:00:00+03:00`))}
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-text-primary">{formatAssetItemsSummary(pass.items)}</p>
                      <p className="text-sm text-text-secondary">
                        {pass.organization_company} → {pass.issuing_department}
                        {pass.vehicle_reg_no ? ` · ${pass.vehicle_reg_no}` : ''}
                      </p>
                      <p className="text-xs text-text-muted">
                        Bearer: {pass.requestee_name} (ID: {pass.requestee_id_no}) · Logged in by {pass.security_officer || 'Gate'}
                      </p>
                      <div className="flex justify-end pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={!selectedDevice}
                          leftIcon={<ArrowUpRight className="h-4 w-4" />}
                          onClick={() => openIncomingExitModal(pass)}
                        >
                          Verify &amp; Sign Out Vendor Gear
                        </Button>
                      </div>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {subTab === 'recent' && (
        <Card>
          <CardHeader>
            <h2 className="text-[15px] font-semibold">Recent Asset Movement Log</h2>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {recentPasses.length === 0 ? (
              <p className="text-sm text-text-secondary">No recent asset returns or completed passes yet.</p>
            ) : (
              recentPasses.map((pass) => (
                <div
                  key={pass.id}
                  className="flex flex-col justify-between gap-2 rounded-xl border border-border bg-surface-muted p-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary">{pass.pass_number}</span>
                      <Badge variant="gray">{ASSET_MOVEMENT_TYPE_LABELS[pass.movement_type]}</Badge>
                      <Badge
                        variant={
                          pass.status === 'cancelled'
                            ? 'danger'
                            : pass.status === 'returned_at_gate'
                              ? 'warning'
                              : 'success'
                        }
                        dot
                      >
                        {pass.status.replace(/_/g, ' ')}
                      </Badge>
                    </div>
                    <p className="mt-1 font-medium">{formatAssetItemsSummary(pass.items)}</p>
                    <p className="text-xs text-text-secondary">
                      {pass.organization_company} · {pass.issuing_department} · Bearer: {pass.requestee_name}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-text-muted">
                    {dateTimeFormat.format(new Date(pass.updated_at))}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal: Gate Security Check & Release */}
      <Modal
        isOpen={releaseTarget !== null}
        onClose={() => {
          if (!releaseMutation.isPending) setReleaseTarget(null);
        }}
        title={releaseTarget ? `Security Check · ${releaseTarget.pass_number}` : 'Security Check'}
        size="sm"
        closeOnOverlayClick={!releaseMutation.isPending}
      >
        {releaseTarget && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-surface-muted p-3 text-sm">
              <p className="font-semibold">{formatAssetItemsSummary(releaseTarget.items)}</p>
              <p className="mt-1 text-text-secondary">
                {releaseTarget.organization_company} · Dept: {releaseTarget.issuing_department}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                Bearer: {releaseTarget.requestee_name} (ID: {releaseTarget.requestee_id_no}) · Authorised by{' '}
                {releaseTarget.authorised_hod || 'Supervisor'}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Vehicle Reg No."
                placeholder="KAA 123A"
                value={releaseVehicleReg}
                onChange={(e) => setReleaseVehicleReg(e.target.value)}
                autoCapitalize="characters"
              />
              <Input
                label="Bearer Tel"
                placeholder="+2547XXXXXXXX"
                value={releaseTel}
                onChange={(e) => setReleaseTel(e.target.value)}
              />
            </div>

            <Textarea
              label="Security check notes (optional)"
              placeholder="Condition verified at gate, seals/tags checked"
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              rows={2}
            />

            <label className="flex items-start gap-2 rounded-lg border border-border bg-surface-muted p-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded accent-primary"
                checked={releaseAcknowledged}
                onChange={(e) => setReleaseAcknowledged(e.target.checked)}
              />
              <span>
                Bearer ID &amp; vehicle verified; requestee confirmed taking the listed items (Officer:{' '}
                <strong>{shiftOfficer || 'Unselected'}</strong>)
              </span>
            </label>

            {releaseError && <p role="alert" className="text-sm text-danger">{releaseError}</p>}

            <div className="flex justify-end gap-3">
              <Button variant="ghost" disabled={releaseMutation.isPending} onClick={() => setReleaseTarget(null)}>
                Cancel
              </Button>
              <Button
                loading={releaseMutation.isPending}
                leftIcon={<CheckCircle className="h-4 w-4" />}
                onClick={submitRelease}
              >
                Verify &amp; Release Out
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Gate Log Return */}
      <Modal
        isOpen={returnTarget !== null}
        onClose={() => {
          if (!returnMutation.isPending) setReturnTarget(null);
        }}
        title={returnTarget ? `Log Return · ${returnTarget.pass_number}` : 'Log Asset Return'}
        size="sm"
        closeOnOverlayClick={!returnMutation.isPending}
      >
        {returnTarget && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-surface-muted p-3 text-sm">
              <p className="font-semibold">{formatAssetItemsSummary(returnTarget.items)}</p>
              <p className="mt-1 text-text-secondary">
                {returnTarget.organization_company} · Returning to {returnTarget.issuing_department}
              </p>
            </div>
            <Textarea
              label="Gate return inspection notes (optional)"
              placeholder="e.g. All items returned intact, forwarded to Kitchen HOD"
              value={returnNotes}
              onChange={(e) => setReturnNotes(e.target.value)}
              rows={3}
            />
            <p className="text-xs text-text-muted">
              Security Officer: <strong>{shiftOfficer || 'Unselected'}</strong>
            </p>
            <div className="flex justify-end gap-3">
              <Button variant="ghost" disabled={returnMutation.isPending} onClick={() => setReturnTarget(null)}>
                Cancel
              </Button>
              <Button
                loading={returnMutation.isPending}
                leftIcon={<RotateCcw className="h-4 w-4" />}
                onClick={submitReturn}
              >
                Log Return at Gate
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Verify Vendor / Hired Gear Exit */}
      <Modal
        isOpen={exitTarget !== null}
        onClose={() => {
          if (!incomingExitMutation.isPending) setExitTarget(null);
        }}
        title={exitTarget ? `Sign Out Vendor Gear · ${exitTarget.pass_number}` : 'Sign Out Vendor Gear'}
        size="sm"
        closeOnOverlayClick={!incomingExitMutation.isPending}
      >
        {exitTarget && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-surface-muted p-3 text-sm">
              <p className="font-semibold">{formatAssetItemsSummary(exitTarget.items)}</p>
              <p className="mt-1 text-text-secondary">
                Belongs to {exitTarget.organization_company} (Dept: {exitTarget.issuing_department})
              </p>
            </div>
            <Textarea
              label="Exit verification notes (optional)"
              placeholder="e.g. All hired items matched incoming log and exited in KAA 123A"
              value={exitNotes}
              onChange={(e) => setExitNotes(e.target.value)}
              rows={2}
            />
            <div className="flex justify-end gap-3">
              <Button variant="ghost" disabled={incomingExitMutation.isPending} onClick={() => setExitTarget(null)}>
                Cancel
              </Button>
              <Button
                loading={incomingExitMutation.isPending}
                leftIcon={<CheckCircle className="h-4 w-4" />}
                onClick={submitIncomingExit}
              >
                Verify &amp; Sign Out
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
