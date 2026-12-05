import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CarFront, CheckCircle, ClipboardCheck, PackageCheck, ShieldAlert, Truck, UserCheck, Users, X } from 'lucide-react';
import { GateAssetMovement } from '@/components/GateAssetMovement';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Tabs } from '@/components/ui/Tabs';
import { toast } from '@/components/ui/Toast';
import { useAuthStore } from '@/services/auth';
import { listAssetPasses } from '@/services/assets';
import { GATE_SHIFT_OFFICERS, useShiftOfficerStore, type GateShiftOfficer } from '@/services/shiftOfficer';
import {
  checkArrival,
  createStaffItems,
  handBackPersonalItem,
  listClearedVisits,
  listGateDevices,
  listOpenStaffItems,
  lookupRepeatVisitor,
  parsePersonalItemDescriptions,
  registerArrival,
  releaseIssuedItem,
  releaseVisit,
  type ArrivalCheck,
  type GateStaffItem,
  type RepeatVisitorMatch,
} from '@/services/gate';
import { getSupabaseClient } from '@/lib/supabase/client';
import { cn, validateKenyanPlate, validatePhoneNumber } from '@/utils/helpers';

type ArrivalForm = {
  fullName: string;
  idType: string;
  idNumber: string;
  phone: string;
  purpose: string;
  hostName: string;
  hostDepartment: string;
  arrivalMode: string;
  plateNo: string;
  headcount: string;
  manifestNotes: string;
  itemsIn: string;
  badgeNo: string;
};

type ItemForm = {
  kind: 'issued' | 'personal';
  staffName: string;
  staffIdNo: string;
  custodianName: string;
  department: string;
  description: string;
  personalItems: string;
  quantity: string;
  reason: string;
};

type ExitChecklist = {
  itemsReturned: boolean;
  badgeReturned: boolean;
  plateChecked: boolean;
};

const initialArrival: ArrivalForm = {
  fullName: '',
  idType: 'National ID',
  idNumber: '',
  phone: '',
  purpose: 'reception_enquiry',
  hostName: '',
  hostDepartment: '',
  arrivalMode: 'foot',
  plateNo: '',
  headcount: '1',
  manifestNotes: '',
  itemsIn: '',
  badgeNo: '',
};

const initialItem: ItemForm = {
  kind: 'personal',
  staffName: '',
  staffIdNo: '',
  custodianName: '',
  department: '',
  description: '',
  personalItems: '',
  quantity: '1',
  reason: '',
};

const arrivalPurposes = [
  { value: 'reception_enquiry', label: 'Reception enquiry' },
  { value: 'hotel_guest', label: 'Hotel guest' },
  { value: 'meeting_conference', label: 'Meeting / conference' },
  { value: 'restaurant_event', label: 'Restaurant / event' },
  { value: 'delivery_supplier', label: 'Delivery / supplier' },
  { value: 'visiting_staff', label: 'Visiting staff' },
  { value: 'contractor_maintenance', label: 'Contractor / maintenance' },
  { value: 'other', label: 'Other' },
];

const staffDepartments = [
  { value: 'Front Office', label: 'Front Office' },
  { value: 'Housekeeping', label: 'Housekeeping' },
  { value: 'F&B Service', label: 'F&B Service' },
  { value: 'F&B Production', label: 'F&B Production' },
  { value: 'Store & Security', label: 'Store & Security' },
];

const arrivalModes = [
  { value: 'foot', label: 'On foot' },
  { value: 'car', label: 'Car' },
  { value: 'motorcycle', label: 'Motorcycle' },
  { value: 'bicycle', label: 'Bicycle' },
  { value: 'bus', label: 'Bus' },
  { value: 'lorry', label: 'Lorry' },
  { value: 'other', label: 'Other' },
];

const idTypes = [
  { value: 'National ID', label: 'National ID' },
  { value: 'Passport', label: 'Passport' },
  { value: 'Driving licence', label: 'Driving licence' },
  { value: 'Staff ID', label: 'Staff ID' },
  { value: 'None', label: 'No ID recorded' },
];

const nairobiDateTime = new Intl.DateTimeFormat('en-KE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Nairobi',
});

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : 'The request could not be completed.';
}

function identityNumberForCheck(form: ArrivalForm): string | null {
  return form.idType === 'None' ? null : form.idNumber.trim();
}

function formatPlate(plate: string): string | null {
  if (!plate.trim()) return null;
  const validation = validateKenyanPlate(plate);
  if (!validation.isValid) throw new Error('Enter a valid Kenyan vehicle registration number.');
  return validation.normalized;
}

function checkIsBlocked(result: ArrivalCheck): boolean {
  return result.blacklisted || !!result.active_visit_id || !!result.active_plate_visit_id;
}

export function GatePage() {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const { officer: shiftOfficer, hydrateForUser, setOfficer: setShiftOfficer } = useShiftOfficerStore();
  const shiftOfficerRef = useRef<HTMLSelectElement>(null);
  const [shiftOfficerReminder, setShiftOfficerReminder] = useState(false);
  const [activeTab, setActiveTab] = useState('arrival');
  const [deviceId, setDeviceId] = useState('');
  const [arrival, setArrival] = useState(initialArrival);
  const [arrivalCheck, setArrivalCheck] = useState<ArrivalCheck | null>(null);
  const [repeatMatch, setRepeatMatch] = useState<RepeatVisitorMatch | null>(null);
  const [dismissedRepeatId, setDismissedRepeatId] = useState<string | null>(null);
  const [arrivalError, setArrivalError] = useState('');
  const [checkingArrival, setCheckingArrival] = useState(false);
  const [savingArrival, setSavingArrival] = useState(false);
  const [item, setItem] = useState<ItemForm>({
    ...initialItem,
  });
  const [savingItem, setSavingItem] = useState(false);
  const [itemError, setItemError] = useState('');
  const [exitChecklists, setExitChecklists] = useState<Record<string, ExitChecklist>>({});
  const [actionError, setActionError] = useState('');
  const personalItemDescriptions = parsePersonalItemDescriptions(item.personalItems);

  const devicesQuery = useQuery({
    queryKey: ['gate', 'devices'],
    queryFn: listGateDevices,
  });
  const clearedVisitsQuery = useQuery({
    queryKey: ['gate', 'cleared-visits'],
    queryFn: listClearedVisits,
  });
  const staffItemsQuery = useQuery({
    queryKey: ['gate', 'staff-items'],
    queryFn: listOpenStaffItems,
  });
  const assetPassesQuery = useQuery({
    queryKey: ['asset-passes'],
    queryFn: listAssetPasses,
  });

  useEffect(() => {
    hydrateForUser(user?.id ?? null);
  }, [hydrateForUser, user?.id]);

  useEffect(() => {
    if (!user) return;
    const client = getSupabaseClient();
    const channel = client
      .channel(`gate-operations-${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'visits' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['gate', 'cleared-visits'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_items' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['gate', 'staff-items'] });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'asset_passes' }, () => {
        void queryClient.invalidateQueries({ queryKey: ['asset-passes'] });
      })
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [queryClient, user]);

  // Non-blocking exact-match repeat visitor lookup when ID/Passport or Phone is entered
  useEffect(() => {
    const cleanId = arrival.idType === 'None' ? '' : arrival.idNumber.trim();
    const phoneCheck = arrival.phone.trim() ? validatePhoneNumber(arrival.phone) : null;
    const validPhone = phoneCheck?.isValid ? phoneCheck.normalized : null;

    if (cleanId.length < 5 && !validPhone) {
      setRepeatMatch(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      void lookupRepeatVisitor({
        idType: arrival.idType,
        idNumber: cleanId.length >= 5 ? cleanId : null,
        phone: validPhone,
      }).then((match) => {
        if (cancelled) return;
        setRepeatMatch(match);
        if (!match) return;
        setArrival((current) => ({
          ...current,
          fullName: current.fullName.trim() ? current.fullName : match.full_name,
          idType:
            !current.idNumber.trim() && match.id_type && idTypes.some((t) => t.value === match.id_type)
              ? match.id_type
              : current.idType,
          phone: current.phone.trim() ? current.phone : (match.phone ?? ''),
        }));
      });
    }, 400);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [arrival.idType, arrival.idNumber, arrival.phone]);

  const mainGateDevices = devicesQuery.data ?? [];
  const selectedDeviceId = deviceId || (mainGateDevices.length === 1 ? mainGateDevices[0].id : '');
  const selectedDevice = mainGateDevices.find((device) => device.id === selectedDeviceId);
  const releasedVisitors = clearedVisitsQuery.data ?? [];
  const staffItems = staffItemsQuery.data ?? [];
  const pendingItems = staffItems.filter((row) => row.kind === 'issued' && row.status === 'pending');
  const rejectedItems = staffItems.filter((row) => row.kind === 'issued' && row.status === 'rejected');
  const authorisedItems = staffItems.filter((row) => row.kind === 'issued' && row.status === 'authorised');
  const personalItems = staffItems.filter((row) => row.kind === 'personal' && row.status === 'in_custody');
  const openAssetCount = (assetPassesQuery.data ?? []).filter(
    (pass) =>
      (pass.direction === 'outgoing' && (pass.status === 'authorised' || pass.status === 'checked_out')) ||
      (pass.direction === 'incoming' && pass.status === 'checked_in'),
  ).length;

  const setArrivalField = <K extends keyof ArrivalForm>(key: K, value: ArrivalForm[K]) => {
    setArrival((current) => ({ ...current, [key]: value }));
    setArrivalCheck(null);
    setArrivalError('');
  };

  const runArrivalCheck = async () => {
    setArrivalError('');
    setArrivalCheck(null);
    if (!arrival.fullName.trim()) {
      setArrivalError('Enter the visitor’s full name.');
      return;
    }
    if (arrival.idType !== 'None' && !arrival.idNumber.trim()) {
      setArrivalError('Enter the visitor’s ID number or choose “No ID recorded”.');
      return;
    }
    const vehicleRequired = ['car', 'motorcycle', 'bus', 'lorry'].includes(arrival.arrivalMode);
    if (vehicleRequired && !arrival.plateNo.trim()) {
      setArrivalError('A registration plate is required for this mode of transport.');
      return;
    }

    let plateNo: string | null;
    try {
      plateNo = formatPlate(arrival.plateNo);
    } catch (error) {
      setArrivalError(messageOf(error));
      return;
    }

    const normalizedPhone = arrival.phone.trim() ? validatePhoneNumber(arrival.phone) : null;
    if (normalizedPhone && !normalizedPhone.isValid) {
      setArrivalError('Enter a valid Kenyan phone number.');
      return;
    }

    setCheckingArrival(true);
    try {
      const result = await checkArrival({
        fullName: arrival.fullName.trim(),
        idType: arrival.idType,
        idNumber: identityNumberForCheck(arrival),
        phone: normalizedPhone?.normalized ?? null,
        plateNo,
      });
      setArrivalCheck(result);
      if (checkIsBlocked(result)) {
        setArrivalError(
          result.blacklisted
            ? `Do not admit: this visitor is blacklisted${result.blacklist_reason ? ` (${result.blacklist_reason})` : ''}.`
            : result.active_visit_id
              ? 'This visitor already has an active visit.'
              : 'This vehicle plate is already on an active visit.',
        );
      }
    } catch (error) {
      setArrivalError(messageOf(error));
    } finally {
      setCheckingArrival(false);
    }
  };

  const submitArrival = async () => {
    setArrivalError('');
    if (!shiftOfficer) {
      setShiftOfficerReminder(true);
      setArrivalError('Please select the active shift officer (Anthony, Joel, John, or Alex) above before checking in a visitor.');
      toast.warning('Select shift officer', 'Choose Anthony, Joel, John, or Alex from the Shift officer dropdown above.');
      shiftOfficerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      shiftOfficerRef.current?.focus();
      return;
    }
    if (!selectedDevice) {
      setArrivalError('Register and select an active main-gate device before logging arrivals.');
      return;
    }
    if (!arrivalCheck || checkIsBlocked(arrivalCheck)) {
      setArrivalError('Run a successful duplicate and blacklist check before saving this arrival.');
      return;
    }

    const normalizedPhone = arrival.phone.trim() ? validatePhoneNumber(arrival.phone) : null;
    if (normalizedPhone && !normalizedPhone.isValid) {
      setArrivalError('Enter a valid Kenyan phone number.');
      return;
    }
    let plateNo: string | null;
    try {
      plateNo = formatPlate(arrival.plateNo);
    } catch (error) {
      setArrivalError(messageOf(error));
      return;
    }
    const headcount = Number.parseInt(arrival.headcount, 10);
    if (!Number.isInteger(headcount) || headcount < 1) {
      setArrivalError('No. of visitors must be a whole number greater than zero.');
      return;
    }

    setSavingArrival(true);
    try {
      const attributedManifest = arrival.manifestNotes.trim()
        ? `${arrival.manifestNotes.trim()} · Shift officer: ${shiftOfficer}`
        : `Shift officer: ${shiftOfficer}`;
      await registerArrival({
        visitId: crypto.randomUUID(),
        deviceId: selectedDevice.id,
        fullName: arrival.fullName.trim(),
        idType: arrival.idType,
        idNumber: identityNumberForCheck(arrival),
        phone: normalizedPhone?.normalized ?? null,
        purpose: arrival.purpose,
        hostName: arrival.hostName.trim() || null,
        hostDepartment: arrival.hostDepartment.trim() || null,
        arrivalMode: arrival.arrivalMode,
        plateNo,
        headcount,
        manifestNotes: attributedManifest,
        itemsIn: arrival.itemsIn.trim() || null,
        badgeNo: arrival.badgeNo.trim() || null,
        expectedDurationMin: null,
      });
      toast.success('Arrival logged', `${arrival.fullName} has been registered.`);
      setArrival(initialArrival);
      setArrivalCheck(null);
      setRepeatMatch(null);
      setDismissedRepeatId(null);
      await queryClient.invalidateQueries({ queryKey: ['gate', 'cleared-visits'] });
    } catch (error) {
      setArrivalError(messageOf(error));
    } finally {
      setSavingArrival(false);
    }
  };

  const submitStaffItem = async () => {
    setItemError('');
    if (!user) {
      setItemError('Sign in before recording a staff item.');
      return;
    }
    if (!item.staffName.trim() || !item.staffIdNo.trim() || !item.department) {
      setItemError('Staff member name, staff ID, and department are required.');
      return;
    }
    let itemsToCreate;
    if (item.kind === 'personal') {
      if (!item.custodianName.trim()) {
        setItemError('Security on duty is required for personal items in custody.');
        return;
      }
      if (personalItemDescriptions.length === 0) {
        setItemError('Enter at least one personal item, with one item per line.');
        return;
      }
      itemsToCreate = personalItemDescriptions.map((description) => ({
        kind: 'personal' as const,
        staffName: item.staffName.trim(),
        staffIdNo: item.staffIdNo.trim(),
        custodianName: item.custodianName.trim(),
        department: item.department.trim(),
        description,
        quantity: 1,
        reason: null,
        requestedBy: user.id,
      }));
    } else {
      if (!item.description.trim()) {
        setItemError('An item description is required.');
        return;
      }
      const quantity = Number.parseInt(item.quantity, 10);
      if (!Number.isInteger(quantity) || quantity < 1) {
        setItemError('Quantity must be a whole number greater than zero.');
        return;
      }
      if (!item.reason.trim()) {
        setItemError('An issue reason is required for departmental items.');
        return;
      }
      itemsToCreate = [{
        kind: 'issued' as const,
        staffName: item.staffName.trim(),
        staffIdNo: item.staffIdNo.trim(),
        custodianName: null,
        department: item.department.trim(),
        description: item.description.trim(),
        quantity,
        reason: item.reason.trim(),
        requestedBy: user.id,
      }];
    }

    setSavingItem(true);
    try {
      await createStaffItems(itemsToCreate);
      toast.success(
        item.kind === 'issued' ? 'Item request recorded' : 'Personal item logged',
        item.kind === 'issued'
          ? 'The item is pending supervisor approval and cannot be released yet.'
          : `${personalItemDescriptions.length} ${personalItemDescriptions.length === 1 ? 'item is' : 'items are'} recorded separately in gate custody.`,
      );
      setItem({
        ...initialItem,
        kind: item.kind,
      });
      await queryClient.invalidateQueries({ queryKey: ['gate', 'staff-items'] });
    } catch (error) {
      setItemError(messageOf(error));
    } finally {
      setSavingItem(false);
    }
  };

  const checklistFor = (visitId: string): ExitChecklist => (
    exitChecklists[visitId] ?? { itemsReturned: false, badgeReturned: false, plateChecked: false }
  );

  const updateChecklist = (visitId: string, key: keyof ExitChecklist, value: boolean) => {
    setExitChecklists((current) => ({
      ...current,
      [visitId]: { ...checklistFor(visitId), [key]: value },
    }));
  };

  const releaseClearedVisit = async (visitId: string, badgeNo: string | null, plateNo: string | null) => {
    const checks = checklistFor(visitId);
    setActionError('');
    try {
      await releaseVisit({
        visitId,
        deviceId: selectedDeviceId,
        itemsReturned: checks.itemsReturned,
        badgeReturned: badgeNo ? checks.badgeReturned : false,
        plateChecked: plateNo ? checks.plateChecked : false,
        exitNotes: shiftOfficer ? `Shift officer: ${shiftOfficer}` : '',
      });
      toast.success('Visitor released', 'The visit has been marked as left.');
      await queryClient.invalidateQueries({ queryKey: ['gate', 'cleared-visits'] });
    } catch (error) {
      setActionError(messageOf(error));
    }
  };

  const runItemAction = async (staffItem: GateStaffItem) => {
    setActionError('');
    try {
      if (staffItem.kind === 'issued') {
        await releaseIssuedItem(staffItem.id, selectedDeviceId);
        toast.success('Issued item released', `${staffItem.description} was signed out.`);
      } else {
        await handBackPersonalItem(staffItem.id, selectedDeviceId);
        toast.success('Personal item handed back', `${staffItem.description} was returned.`);
      }
      await queryClient.invalidateQueries({ queryKey: ['gate', 'staff-items'] });
    } catch (error) {
      setActionError(messageOf(error));
    }
  };

  const tabs = [
    { id: 'arrival', label: 'New Arrival', icon: <Users className="h-4 w-4" /> },
    { id: 'release', label: 'Visitor Exit', icon: <ClipboardCheck className="h-4 w-4" />, count: releasedVisitors.length },
    { id: 'items', label: 'Staff Items', icon: <PackageCheck className="h-4 w-4" />, count: pendingItems.length + authorisedItems.length + personalItems.length },
    { id: 'assets', label: 'Asset Movement', icon: <Truck className="h-4 w-4" />, count: openAssetCount },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h1 className="text-xl font-bold text-text-primary sm:text-2xl">Gate Control</h1>
          <p className="text-sm text-text-secondary">Record arrivals, verify release checklists, and control staff &amp; hotel assets</p>
        </div>
        <Badge variant="primary" dot>
          {profile?.displayName || 'Gate Officer'}
          {shiftOfficer ? ` · ${shiftOfficer}` : ''}
        </Badge>
      </div>

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1">
            <Select
              label="Gate device"
              value={selectedDeviceId}
              onChange={(event) => setDeviceId(event.target.value)}
              options={mainGateDevices.map((device) => ({ value: device.id, label: device.name }))}
              placeholder="Select registered gate device"
              disabled={devicesQuery.isPending || mainGateDevices.length === 0}
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <Select
              ref={shiftOfficerRef}
              label="Shift officer"
              value={shiftOfficer}
              onChange={(event) => {
                setShiftOfficer(user?.id ?? null, event.target.value as GateShiftOfficer | '');
                setShiftOfficerReminder(false);
                if (arrivalError.includes('shift officer')) setArrivalError('');
              }}
              options={GATE_SHIFT_OFFICERS.map((name) => ({ value: name, label: name }))}
              placeholder="Select shift officer"
              className={cn(shiftOfficerReminder && !shiftOfficer && 'border-warning ring-4 ring-warning/20')}
            />
          </div>
          <Badge variant={devicesQuery.isError ? 'danger' : selectedDevice ? 'success' : 'warning'} dot>
            {devicesQuery.isError ? 'Device list unavailable' : selectedDevice ? 'Device connected' : 'Device registration required'}
          </Badge>
          {devicesQuery.isError && <p role="alert" className="w-full text-sm text-danger">{messageOf(devicesQuery.error)}</p>}
          {!devicesQuery.isPending && !devicesQuery.isError && mainGateDevices.length === 0 && (
            <p className="w-full text-sm text-warning">No active main-gate device is registered. Ask an ICT administrator to register the physical gate tablet.</p>
          )}
        </CardContent>
      </Card>

      <Tabs tabs={tabs} activeTab={activeTab} onChange={setActiveTab} variant="pills" className="flex-wrap" />
      {actionError && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-danger">{actionError}</p>}

      {activeTab === 'arrival' && (
        <Card>
          <CardHeader>
            <h2 className="text-[15px] font-semibold">Visitor Check-in</h2>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              <Input label="Visitor full name" value={arrival.fullName} onChange={(event) => setArrivalField('fullName', event.target.value)} autoComplete="off" />
              <Select label="ID type" value={arrival.idType} onChange={(event) => setArrivalField('idType', event.target.value)} options={idTypes} />
              {arrival.idType !== 'None' && (
                <Input label="ID/Passport Number" value={arrival.idNumber} onChange={(event) => setArrivalField('idNumber', event.target.value)} autoComplete="off" />
              )}
              <Input label="Phone number (optional)" type="tel" placeholder="+2547XXXXXXXX" value={arrival.phone} onChange={(event) => setArrivalField('phone', event.target.value)} />
              <Select label="Visit purpose" value={arrival.purpose} onChange={(event) => setArrivalField('purpose', event.target.value)} options={arrivalPurposes} />
              <Select label="Mode of transport" value={arrival.arrivalMode} onChange={(event) => setArrivalField('arrivalMode', event.target.value)} options={arrivalModes} />
              <Input label="Host name (optional)" value={arrival.hostName} onChange={(event) => setArrivalField('hostName', event.target.value)} />
              <Input label="Host department (optional)" value={arrival.hostDepartment} onChange={(event) => setArrivalField('hostDepartment', event.target.value)} />
              {['car', 'motorcycle', 'bus', 'lorry'].includes(arrival.arrivalMode) && (
                <Input label="Kenyan registration plate" placeholder="KAA 123A" value={arrival.plateNo} onChange={(event) => setArrivalField('plateNo', event.target.value)} autoCapitalize="characters" />
              )}
              <Input label="No. of visitors" type="number" min="1" value={arrival.headcount} onChange={(event) => setArrivalField('headcount', event.target.value)} />
              <Input label="Visitor badge No. (optional)" value={arrival.badgeNo} onChange={(event) => setArrivalField('badgeNo', event.target.value)} />
              <Textarea className="md:col-span-2 lg:col-span-3" label="Belongings/equipment/items declared (optional)" value={arrival.itemsIn} onChange={(event) => setArrivalField('itemsIn', event.target.value)} rows={2} />
              <Textarea className="md:col-span-2 lg:col-span-3" label="Group name (optional)" value={arrival.manifestNotes} onChange={(event) => setArrivalField('manifestNotes', event.target.value)} rows={2} />
            </div>

            {repeatMatch && dismissedRepeatId !== repeatMatch.visitor_id && (
              <div
                role="status"
                className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2.5 text-sm text-text-primary"
              >
                <div className="flex items-center gap-2">
                  <UserCheck className="h-4 w-4 shrink-0 text-primary" />
                  <span>
                    <strong>Returning visitor</strong>
                    {repeatMatch.last_visit_at
                      ? ` · Last visit: ${nairobiDateTime.format(new Date(repeatMatch.last_visit_at))}`
                      : ' · Previously registered'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedRepeatId(repeatMatch.visitor_id)}
                  className="rounded p-1 text-text-muted hover:bg-surface-hover hover:text-text-primary"
                  aria-label="Dismiss returning visitor notice"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            {arrivalError && <p role="alert" className="mt-4 rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger">{arrivalError}</p>}
            {arrivalCheck && !checkIsBlocked(arrivalCheck) && (
              <p role="status" className="mt-4 rounded-lg border border-success/30 bg-success/10 p-3 text-sm text-success">
                {arrivalCheck.visitor_id
                  ? `Known visitor${arrivalCheck.visitor_name ? `: ${arrivalCheck.visitor_name}` : ''}. No blacklist or active-visit match found.`
                  : 'No matching visitor, blacklist, active visit, or active vehicle plate found.'}
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-3">
              <Button variant="outline" loading={checkingArrival} onClick={() => void runArrivalCheck()}>
                Register visitor
              </Button>
              <Button
                loading={savingArrival}
                disabled={!arrivalCheck || checkIsBlocked(arrivalCheck) || !selectedDevice}
                onClick={() => void submitArrival()}
                leftIcon={<Users className="h-4 w-4" />}
              >
                Check-in visitor
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {activeTab === 'release' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <CarFront className="h-4 w-4 text-primary" />
            <h2 className="text-[15px] font-semibold">Cleared visitors awaiting gate release</h2>
          </div>
          {clearedVisitsQuery.isPending ? (
            <Card><CardContent><p className="text-text-secondary">Loading cleared visitors…</p></CardContent></Card>
          ) : clearedVisitsQuery.isError ? (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-danger">{messageOf(clearedVisitsQuery.error)}</p>
          ) : releasedVisitors.length === 0 ? (
            <Card><CardContent><p className="text-text-secondary">No cleared visitors are waiting for release.</p></CardContent></Card>
          ) : releasedVisitors.map((visit) => {
            const checklist = checklistFor(visit.id);
            const complete = checklist.itemsReturned && (!visit.badge_no || checklist.badgeReturned) && (!visit.plate_no || checklist.plateChecked);
            return (
              <Card key={visit.id}>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold">{visit.visitor.full_name}</h3>
                      <p className="text-sm text-text-secondary">
                        {visit.purpose.replace(/_/g, ' ')} · {visit.arrival_mode} · No. of visitors: {visit.headcount}
                      </p>
                      <p className="text-sm text-text-secondary">Arrived {nairobiDateTime.format(new Date(visit.gate_in_at))}</p>
                    </div>
                    <Badge variant="success" dot>Cleared by reception</Badge>
                  </div>
                  {visit.plate_no && (
                    <p className="rounded-xl border border-border bg-surface-muted p-3 font-mono text-lg">
                      Vehicle plate: <strong>{visit.plate_no}</strong>
                    </p>
                  )}
                  {visit.items_in && <p className="text-sm text-text-secondary">Belongings/equipment/items declared: {visit.items_in}</p>}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border p-3">
                      <input type="checkbox" checked={checklist.itemsReturned} onChange={(event) => updateChecklist(visit.id, 'itemsReturned', event.target.checked)} />
                      <span>Items returned</span>
                    </label>
                    {visit.badge_no && (
                      <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border p-3">
                        <input type="checkbox" checked={checklist.badgeReturned} onChange={(event) => updateChecklist(visit.id, 'badgeReturned', event.target.checked)} />
                        <span>Badge {visit.badge_no} returned</span>
                      </label>
                    )}
                    {visit.plate_no && (
                      <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border p-3">
                        <input type="checkbox" checked={checklist.plateChecked} onChange={(event) => updateChecklist(visit.id, 'plateChecked', event.target.checked)} />
                        <span>Kenyan plate checked</span>
                      </label>
                    )}
                  </div>
                  <Button
                    disabled={!complete || !selectedDevice}
                    onClick={() => void releaseClearedVisit(visit.id, visit.badge_no, visit.plate_no)}
                    leftIcon={<CheckCircle className="h-4 w-4" />}
                  >
                    Confirm checklist & release
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {activeTab === 'items' && (
        <div className="grid gap-3 xl:grid-cols-2">
          <Card>
            <CardHeader><h2 className="text-[15px] font-semibold">Log staff item</h2></CardHeader>
            <CardContent className="space-y-3">
              <Select
                label="Item type"
                value={item.kind}
                onChange={(event) => setItem((current) => ({ ...current, kind: event.target.value as ItemForm['kind'] }))}
                options={[
                  { value: 'personal', label: 'Personal item — guard custody' },
                  { value: 'issued', label: 'Departmental issued item — supervisor approval required' },
                ]}
              />
              {item.kind === 'personal' && (
                <Input
                  label="Security on duty"
                  value={item.custodianName}
                  onChange={(event) => setItem((current) => ({ ...current, custodianName: event.target.value }))}
                  autoComplete="off"
                  required
                />
              )}
              <Input label="Staff member name" value={item.staffName} onChange={(event) => setItem((current) => ({ ...current, staffName: event.target.value }))} required />
              <Input label="Staff ID number" value={item.staffIdNo} onChange={(event) => setItem((current) => ({ ...current, staffIdNo: event.target.value }))} required />
              <Select
                label="Department"
                value={item.department}
                onChange={(event) => setItem((current) => ({ ...current, department: event.target.value }))}
                options={staffDepartments}
                placeholder="Select staff department"
                required
              />
              {item.kind === 'personal' ? (
                <>
                  <Textarea
                    label="Personal items (one per line)"
                    value={item.personalItems}
                    onChange={(event) => setItem((current) => ({ ...current, personalItems: event.target.value }))}
                    rows={4}
                    placeholder={'Phone\nLaptop\nUmbrella'}
                    helperText="Each line is saved as a separate custody record so items can be handed back individually."
                  />
                  <p className="text-sm text-text-secondary" aria-live="polite">
                    {personalItemDescriptions.length} {personalItemDescriptions.length === 1 ? 'item' : 'items'} will be recorded separately.
                  </p>
                </>
              ) : (
                <>
                  <Input label="Item description" value={item.description} onChange={(event) => setItem((current) => ({ ...current, description: event.target.value }))} />
                  <Input label="Quantity" type="number" min="1" value={item.quantity} onChange={(event) => setItem((current) => ({ ...current, quantity: event.target.value }))} />
                  <Textarea label="Reason for taking item out" value={item.reason} onChange={(event) => setItem((current) => ({ ...current, reason: event.target.value }))} rows={2} />
                </>
              )}
              {itemError && <p role="alert" className="text-sm text-danger">{itemError}</p>}
              <Button loading={savingItem} onClick={() => void submitStaffItem()}>
                {item.kind === 'issued'
                  ? 'Submit for supervisor approval'
                  : `Record ${personalItemDescriptions.length || ''} ${personalItemDescriptions.length === 1 ? 'item' : 'items'} in custody`}
              </Button>
            </CardContent>
          </Card>

          <div className="space-y-3">
            <Card>
              <CardHeader><h2 className="flex items-center gap-2 text-[15px] font-semibold"><ShieldAlert className="h-4 w-4 text-danger" />Do not release</h2></CardHeader>
              <CardContent className="space-y-3">
                {staffItemsQuery.isPending ? <p className="text-sm text-text-secondary">Loading staff items…</p> : null}
                {staffItemsQuery.isError ? <p role="alert" className="text-sm text-danger">{messageOf(staffItemsQuery.error)}</p> : null}
                {[...pendingItems, ...rejectedItems].length === 0 && !staffItemsQuery.isPending && (
                  <p className="text-sm text-text-secondary">No pending or rejected issued items.</p>
                )}
                {[...pendingItems, ...rejectedItems].map((row) => (
                  <div key={row.id} className="rounded-lg border border-danger/30 bg-danger/10 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong>{row.description} × {row.quantity}</strong>
                      <Badge variant="danger" dot>DO NOT RELEASE</Badge>
                    </div>
                    <p className="mt-1 text-sm">{row.staff_name} · {row.department} · {row.status}</p>
                    {(row.reason || row.status_reason) && <p className="mt-1 text-sm">{row.status_reason || row.reason}</p>}
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><h2 className="text-[15px] font-semibold">Gate hand-back / release</h2></CardHeader>
              <CardContent className="space-y-2.5">
                {authorisedItems.map((row) => (
                  <StaffItemAction key={row.id} item={row} onAction={runItemAction} disabled={!selectedDevice} actionLabel="Release authorised item" />
                ))}
                {personalItems.map((row) => (
                  <StaffItemAction key={row.id} item={row} onAction={runItemAction} disabled={!selectedDevice} actionLabel="Hand back personal item" />
                ))}
                {!staffItemsQuery.isPending && authorisedItems.length === 0 && personalItems.length === 0 && (
                  <p className="text-sm text-text-secondary">No authorised items or personal items in custody.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {activeTab === 'assets' && (
        <GateAssetMovement
          selectedDevice={selectedDevice}
          shiftOfficer={shiftOfficer}
          onRequireOfficer={() => {
            setShiftOfficerReminder(true);
            toast.warning('Select shift officer', 'Choose Anthony, Joel, John, or Alex from the Shift officer dropdown above.');
            shiftOfficerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            shiftOfficerRef.current?.focus();
          }}
        />
      )}
    </div>
  );
}

function StaffItemAction({
  item,
  onAction,
  disabled,
  actionLabel,
}: {
  item: GateStaffItem;
  onAction: (item: GateStaffItem) => void;
  disabled: boolean;
  actionLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
      <div>
        <p className="font-medium">{item.description} × {item.quantity}</p>
        <p className="text-sm text-text-secondary">{item.staff_name} · {item.department} · {item.staff_id_no}</p>
        {item.kind === 'personal' && (
          <p className="text-sm text-text-muted">Security on duty: {item.custodian_name || 'Not recorded'}</p>
        )}
      </div>
      <Button size="sm" disabled={disabled} onClick={() => onAction(item)}>{actionLabel}</Button>
    </div>
  );
}
