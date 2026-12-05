import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle, Clock, FileText, Plus } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input, Select, Textarea } from '@/components/ui/Input';
import { Tabs, TabPanel } from '@/components/ui/Tabs';
import { toast } from '@/components/ui/Toast';
import { useAuthStore } from '@/services/auth';
import {
  GATE_SHIFT_OFFICERS,
  RECEPTION_SHIFT_OFFICERS,
  useReceptionistStore,
  useShiftOfficerStore,
  type GateShiftOfficer,
  type ReceptionShiftOfficer,
} from '@/services/shiftOfficer';
import {
  acknowledgeHandoverNote,
  acknowledgeShiftHandover,
  closeHandoverNote,
  createHandoverNote,
  createShiftHandover,
  listHandoverNotes,
  listShiftHandovers,
  type HandoverDepartment,
  type HandoverNote,
  type ShiftHandover,
} from '@/services/handover';
import { formatDateTime } from '@/utils/helpers';

function toLocalInputValue(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function ShiftHandoverPage() {
  const queryClient = useQueryClient();
  const { profile, user } = useAuthStore();
  const { officer: activeShiftOfficer, hydrateForUser, clearOfficer } = useShiftOfficerStore();
  const {
    receptionist: activeReceptionist,
    hydrateForUser: hydrateReceptionistForUser,
    clearReceptionist,
  } = useReceptionistStore();
  const isManager = profile?.role === 'manager' || profile?.role === 'ict_admin';
  const defaultDepartment: HandoverDepartment = profile?.role === 'gate_officer' ? 'gate' : 'reception';
  const [department, setDepartment] = useState<HandoverDepartment>(defaultDepartment);
  const [activeTab, setActiveTab] = useState('current');
  const [shiftStart, setShiftStart] = useState(() => toLocalInputValue(new Date(Date.now() - 15 * 60_000)));
  const [shiftEnd, setShiftEnd] = useState(() => toLocalInputValue(new Date(Date.now() + 8 * 60 * 60_000)));
  const [handoverOfficer, setHandoverOfficer] = useState<GateShiftOfficer | ''>('');
  const [handoverReceptionist, setHandoverReceptionist] = useState<ReceptionShiftOfficer | ''>('');
  const [noteBody, setNoteBody] = useState('');
  const [notePriority, setNotePriority] = useState<HandoverNote['priority']>('normal');

  useEffect(() => {
    hydrateForUser(user?.id ?? null);
    hydrateReceptionistForUser(user?.id ?? null);
  }, [hydrateForUser, hydrateReceptionistForUser, user?.id]);

  useEffect(() => {
    if (department === 'gate' && activeShiftOfficer && !handoverOfficer) {
      setHandoverOfficer(activeShiftOfficer);
    }
  }, [department, activeShiftOfficer, handoverOfficer]);

  useEffect(() => {
    if (department === 'reception' && activeReceptionist && !handoverReceptionist) {
      setHandoverReceptionist(activeReceptionist);
    }
  }, [department, activeReceptionist, handoverReceptionist]);

  const handoversQuery = useQuery({
    queryKey: ['handover', department, 'shifts'],
    queryFn: () => listShiftHandovers(department),
  });
  const notesQuery = useQuery({
    queryKey: ['handover', department, 'notes'],
    queryFn: () => listHandoverNotes(department),
  });
  const invalidateHandover = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['handover', department, 'shifts'] }),
      queryClient.invalidateQueries({ queryKey: ['handover', department, 'notes'] }),
      queryClient.invalidateQueries({ queryKey: ['manager'] }),
    ]);
  };
  const createShiftMutation = useMutation({
    mutationFn: () => createShiftHandover(department, new Date(shiftStart).toISOString(), new Date(shiftEnd).toISOString()),
    onSuccess: async () => {
      const signedOutBy = department === 'gate' ? handoverOfficer : handoverReceptionist;
      if (department === 'gate') {
        clearOfficer(user?.id ?? null);
        setHandoverOfficer('');
      } else {
        clearReceptionist(user?.id ?? null);
        setHandoverReceptionist('');
      }
      await invalidateHandover();
      toast.success(
        'Shift signed out',
        signedOutBy
          ? `Shift handover saved for ${signedOutBy}. Active ${department === 'gate' ? 'shift officer' : 'receptionist'} has been reset.`
          : 'The live operational snapshot has been saved for the incoming staff member.',
      );
    },
    onError: (error) => toast.error('Could not create handover', error instanceof Error ? error.message : 'Please try again.'),
  });
  const acknowledgeShiftMutation = useMutation({
    mutationFn: (handover: ShiftHandover) => acknowledgeShiftHandover(handover.id),
    onSuccess: async () => {
      await invalidateHandover();
      toast.success('Handover acknowledged', 'You are recorded as the incoming staff member.');
    },
    onError: (error) => toast.error('Could not acknowledge handover', error instanceof Error ? error.message : 'Please try again.'),
  });
  const noteMutation = useMutation({
    mutationFn: () => createHandoverNote(department, noteBody, notePriority),
    onSuccess: async () => {
      await invalidateHandover();
      setNoteBody('');
      setNotePriority('normal');
      toast.success('Handover note added');
    },
    onError: (error) => toast.error('Could not add note', error instanceof Error ? error.message : 'Please try again.'),
  });
  const acknowledgeNoteMutation = useMutation({
    mutationFn: (noteId: string) => acknowledgeHandoverNote(noteId),
    onSuccess: invalidateHandover,
    onError: (error) => toast.error('Could not acknowledge note', error instanceof Error ? error.message : 'Please try again.'),
  });
  const closeNoteMutation = useMutation({
    mutationFn: (noteId: string) => closeHandoverNote(noteId),
    onSuccess: async () => {
      await invalidateHandover();
      toast.success('Note closed');
    },
    onError: (error) => toast.error('Could not close note', error instanceof Error ? error.message : 'Please try again.'),
  });

  const handovers = handoversQuery.data ?? [];
  const activeHandovers = handovers.filter((handover) => !handover.signed_in_at);
  const completedHandovers = handovers.filter((handover) => !!handover.signed_in_at);
  const notes = notesQuery.data ?? [];
  const canCreateShift = department === 'gate'
    ? profile?.role === 'gate_officer'
    : profile?.role === 'receptionist';
  const canCreateNote = profile?.role === 'manager'
    || (department === 'gate' && profile?.role === 'gate_officer')
    || (department === 'reception' && profile?.role === 'receptionist');
  const queryError = handoversQuery.error ?? notesQuery.error;

  const renderSnapshot = (handover: ShiftHandover) => (
    <div className="grid gap-2 sm:grid-cols-3">
      {[
        ['Visitors inside', handover.snapshot.visits_inside],
        ['Cleared today', handover.snapshot.visits_cleared_today],
        ['Pending issued items', handover.snapshot.pending_issued_items],
        ['Personal items in custody', handover.snapshot.personal_items_in_custody],
        ['Open notes', handover.snapshot.open_handover_notes],
        ...(handover.snapshot.assets_out_on_pass !== undefined
          ? [
              ['Assets awaiting gate', handover.snapshot.assets_awaiting_gate ?? 0],
              ['Hotel assets outside', handover.snapshot.assets_out_on_pass ?? 0],
              ['Vendor gear inside', handover.snapshot.incoming_vendor_assets ?? 0],
            ]
          : []),
      ].map(([label, count]) => (
        <div key={label} className="rounded-lg border border-border bg-surface-muted p-2.5">
          <p className="text-[11px] text-text-muted">{label}</p>
          <p className="text-base font-bold text-primary">{count}</p>
        </div>
      ))}
    </div>
  );

  const renderHandover = (handover: ShiftHandover, current: boolean) => (
    <Card key={handover.id}>
      <CardHeader>
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-semibold">{department === 'gate' ? 'Gate' : 'Reception'} shift handover</h3>
            <p className="text-sm text-text-muted">{formatDateTime(new Date(handover.shift_start))} – {formatDateTime(new Date(handover.shift_end))}</p>
          </div>
          <Badge variant={current ? 'warning' : 'success'} dot>{current ? 'Awaiting acknowledgement' : 'Completed'}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-text-secondary">
          <span>Outgoing: {handover.outgoing_name}</span>
          <span>Incoming: {handover.incoming_name ?? 'Awaiting sign-in'}</span>
          {handover.signed_out_at && <span>Signed out: {formatDateTime(new Date(handover.signed_out_at))}</span>}
          {handover.signed_in_at && <span>Signed in: {formatDateTime(new Date(handover.signed_in_at))}</span>}
        </div>
        {renderSnapshot(handover)}
        {current && handover.outgoing_user !== user?.id && (
          <div className="flex justify-end">
            <Button
              leftIcon={<CheckCircle className="h-4 w-4" />}
              loading={acknowledgeShiftMutation.isPending && acknowledgeShiftMutation.variables?.id === handover.id}
              disabled={acknowledgeShiftMutation.isPending}
              onClick={() => acknowledgeShiftMutation.mutate(handover)}
            >
              Acknowledge & Take Over
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-xl font-bold text-text-primary sm:text-2xl">Shift Handover</h1>
          <p className="text-sm text-text-secondary">Record an operational snapshot, handover notes, and incoming acknowledgements.</p>
        </div>
        <div className="flex items-center gap-3">
          {isManager && (
            <Select label="Department" value={department} onChange={(event) => setDepartment(event.target.value as HandoverDepartment)} options={[
              { value: 'gate', label: 'Gate' },
              { value: 'reception', label: 'Reception' },
            ]} />
          )}
          <Badge variant="primary" dot>{department === 'gate' ? 'Gate' : 'Reception'}</Badge>
        </div>
      </div>

      {queryError && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-danger">
          Could not load handover data: {queryError instanceof Error ? queryError.message : 'Please retry.'}
        </p>
      )}

      <Tabs tabs={[
        { id: 'current', label: 'Current', icon: <Clock className="h-4 w-4" />, count: activeHandovers.length },
        { id: 'notes', label: 'Handover Notes', icon: <FileText className="h-4 w-4" />, count: notes.filter((note) => note.open).length },
        { id: 'history', label: 'History', icon: <FileText className="h-4 w-4" />, count: completedHandovers.length },
      ]} activeTab={activeTab} onChange={setActiveTab} />

      <TabPanel id="current" activeTab={activeTab}>
        {canCreateShift && (
          <Card className="mb-4">
            <CardHeader><h2 className="font-semibold">Sign out this shift</h2></CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                {department === 'gate' ? (
                  <div className="sm:col-span-3 md:max-w-xs">
                    <Select
                      label="Outgoing shift officer"
                      value={handoverOfficer}
                      onChange={(event) => setHandoverOfficer(event.target.value as GateShiftOfficer | '')}
                      placeholder="Select shift officer"
                      options={GATE_SHIFT_OFFICERS.map((name) => ({ value: name, label: name }))}
                    />
                  </div>
                ) : (
                  <div className="sm:col-span-3 md:max-w-xs">
                    <Select
                      label="Outgoing receptionist"
                      value={handoverReceptionist}
                      onChange={(event) => setHandoverReceptionist(event.target.value as ReceptionShiftOfficer | '')}
                      placeholder="Select receptionist"
                      options={RECEPTION_SHIFT_OFFICERS.map((name) => ({ value: name, label: name }))}
                    />
                  </div>
                )}
                <Input label="Shift starts" type="datetime-local" value={shiftStart} onChange={(event) => setShiftStart(event.target.value)} required />
                <Input label="Shift ends" type="datetime-local" value={shiftEnd} onChange={(event) => setShiftEnd(event.target.value)} required />
                <Button
                  leftIcon={<Plus className="h-4 w-4" />}
                  loading={createShiftMutation.isPending}
                  disabled={!shiftStart || !shiftEnd || new Date(shiftEnd) <= new Date(shiftStart)}
                  onClick={() => createShiftMutation.mutate()}
                >
                  Create Handover
                </Button>
              </div>
              <p className="mt-2 text-xs text-text-muted">A handover captures current visit and item totals. Only one unacknowledged handover can exist per department.</p>
            </CardContent>
          </Card>
        )}

        {handoversQuery.isPending ? <p className="text-sm text-text-secondary">Loading active handovers…</p> : (
          <div className="space-y-4">
            {activeHandovers.map((handover) => renderHandover(handover, true))}
            {activeHandovers.length === 0 && !handoversQuery.error && (
              <Card><CardContent className="py-8 text-center">
                <Clock className="mx-auto mb-3 h-10 w-10 text-text-muted" />
                <h3 className="font-medium">No active handovers</h3>
                <p className="mt-1 text-sm text-text-muted">{canCreateShift ? 'Sign out your shift to create a handover record.' : 'The outgoing staff member has not created a handover yet.'}</p>
              </CardContent></Card>
            )}
          </div>
        )}
      </TabPanel>

      <TabPanel id="notes" activeTab={activeTab}>
        {canCreateNote && (
          <Card className="mb-4">
            <CardHeader><h2 className="font-semibold">Add a shift note</h2></CardHeader>
            <CardContent>
              <div className="space-y-4">
                <Textarea label="Note" value={noteBody} onChange={(event) => setNoteBody(event.target.value)} maxLength={2000} required placeholder="Record an operational issue or information the next shift needs." />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <Select label="Priority" value={notePriority} onChange={(event) => setNotePriority(event.target.value as HandoverNote['priority'])} options={[
                    { value: 'normal', label: 'Normal' },
                    { value: 'urgent', label: 'Urgent' },
                  ]} />
                  <Button loading={noteMutation.isPending} disabled={!noteBody.trim()} onClick={() => noteMutation.mutate()}>Save Note</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {notesQuery.isPending ? <p className="text-sm text-text-secondary">Loading notes…</p> : (
          <div className="space-y-3">
            {notes.map((note) => (
              <Card key={note.id}>
                <CardContent className="space-y-3">
                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div>
                      <p className="whitespace-pre-wrap">{note.body}</p>
                      <p className="mt-2 text-xs text-text-muted">{note.creator_name} · {formatDateTime(new Date(note.created_at))}</p>
                    </div>
                    <Badge variant={!note.open ? 'gray' : note.priority === 'urgent' ? 'danger' : 'warning'} dot>
                      {!note.open ? 'Closed' : note.priority === 'urgent' ? 'Urgent' : 'Open'}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                    <span className="text-sm text-text-muted">{note.acknowledgements} acknowledgement{note.acknowledgements === 1 ? '' : 's'}</span>
                    <div className="flex gap-2">
                      {note.open && !note.acknowledged && (
                        <Button variant="outline" size="sm" loading={acknowledgeNoteMutation.isPending} disabled={acknowledgeNoteMutation.isPending} onClick={() => acknowledgeNoteMutation.mutate(note.id)}>
                          Acknowledge
                        </Button>
                      )}
                      {note.open && (note.created_by === user?.id || isManager) && (
                        <Button variant="ghost" size="sm" loading={closeNoteMutation.isPending} disabled={closeNoteMutation.isPending} onClick={() => closeNoteMutation.mutate(note.id)}>
                          Close note
                        </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
            {notes.length === 0 && !notesQuery.error && (
              <Card><CardContent className="py-8 text-center text-sm text-text-muted">No handover notes for this department.</CardContent></Card>
            )}
          </div>
        )}
      </TabPanel>

      <TabPanel id="history" activeTab={activeTab}>
        {handoversQuery.isPending ? <p className="text-sm text-text-secondary">Loading completed handovers…</p> : (
          <div className="space-y-4">
            {completedHandovers.map((handover) => renderHandover(handover, false))}
            {completedHandovers.length === 0 && !handoversQuery.error && (
              <Card><CardContent className="py-8 text-center text-sm text-text-muted">No completed handovers recorded yet.</CardContent></Card>
            )}
          </div>
        )}
      </TabPanel>
    </div>
  );
}
