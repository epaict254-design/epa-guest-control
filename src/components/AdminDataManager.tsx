import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Database, Search, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { toast } from '@/components/ui/Toast';
import {
  adminDeleteRecords,
  adminPurgeOperationalData,
  listAdminRecords,
  type AdminRecordSummary,
  type DeletableEntity,
  type PurgeScope,
} from '@/services/admin';

type BrowseEntity = Exclude<DeletableEntity, 'devices'>;

const ENTITY_OPTIONS: Array<{ id: BrowseEntity; label: string; cascadeNote: string }> = [
  {
    id: 'visits',
    label: 'Visits',
    cascadeNote: 'Removes visit records, unlinks handover notes, scrubs audit logs, and cleans up orphaned visitor profiles.',
  },
  {
    id: 'visitors',
    label: 'Visitors',
    cascadeNote: 'Removes visitor profiles together with all their visits, ID access logs, and audit log residues.',
  },
  {
    id: 'asset_passes',
    label: 'Asset Passes',
    cascadeNote: 'Removes hotel asset movement passes (outgoing/incoming) and their audit log entries.',
  },
  {
    id: 'staff_items',
    label: 'Staff Items',
    cascadeNote: 'Removes staff-issued & custody items, unlinks handover notes, and scrubs audit log entries.',
  },
  {
    id: 'shift_handovers',
    label: 'Shift Handovers',
    cascadeNote: 'Removes shift handover snapshots and their audit log entries.',
  },
  {
    id: 'handover_notes',
    label: 'Handover Notes',
    cascadeNote: 'Removes handover notes, all staff acknowledgements, and tied audit log entries.',
  },
  {
    id: 'audit_log',
    label: 'Audit Logs',
    cascadeNote: 'Removes selected audit log entries.',
  },
];

const PURGE_SCOPES: Array<{ value: PurgeScope; label: string; description: string }> = [
  {
    value: 'all_operational',
    label: 'All Operational & Test Data (Pre-launch Reset)',
    description: 'Deletes all visits, visitors, asset passes, staff items, handovers, notes, ID logs & audit logs. Preserves staff accounts, devices & settings.',
  },
  {
    value: 'visits_and_visitors',
    label: 'Visits, Visitors & ID Access Logs',
    description: 'Deletes all visitor profiles, visits, ID access logs, and their audit log entries.',
  },
  {
    value: 'asset_passes',
    label: 'Hotel Asset Passes Only',
    description: 'Deletes all asset passes, scrubs their audit entries, and resets pass numbering back to EPA-AP-00001.',
  },
  {
    value: 'staff_items',
    label: 'Staff Items Only',
    description: 'Deletes all staff personal & issued item records and their audit entries.',
  },
  {
    value: 'handovers',
    label: 'Shift Handovers & Notes Only',
    description: 'Deletes all shift handovers, handover notes, acknowledgements, and their audit entries.',
  },
  {
    value: 'audit_log',
    label: 'Audit & ID Access Logs Only',
    description: 'Deletes audit_log and id_access_log entries.',
  },
];

const dateFormat = new Intl.DateTimeFormat('en-KE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Nairobi',
});

export function AdminDataManager() {
  const queryClient = useQueryClient();
  const [entity, setEntity] = useState<BrowseEntity>('visits');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleteOrphanVisitors, setDeleteOrphanVisitors] = useState(true);

  // Confirm targeted delete modal
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null);

  // Bulk purge modal
  const [purgeScope, setPurgeScope] = useState<PurgeScope>('all_operational');
  const [showPurgeModal, setShowPurgeModal] = useState(false);
  const [purgeConfirmText, setPurgeConfirmText] = useState('');

  const recordsQuery = useQuery({
    queryKey: ['admin', 'records', entity],
    queryFn: () => listAdminRecords(entity),
  });

  const invalidateEverything = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
      queryClient.invalidateQueries({ queryKey: ['gate'] }),
      queryClient.invalidateQueries({ queryKey: ['reception'] }),
      queryClient.invalidateQueries({ queryKey: ['supervisor'] }),
      queryClient.invalidateQueries({ queryKey: ['asset-passes'] }),
      queryClient.invalidateQueries({ queryKey: ['manager'] }),
      queryClient.invalidateQueries({ queryKey: ['handover'] }),
      queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    ]);
  };

  const deleteMutation = useMutation({
    mutationFn: adminDeleteRecords,
    onSuccess: async (res) => {
      await invalidateEverything();
      setSelectedIds(new Set());
      setPendingDeleteIds(null);
      toast.success(
        'Records cleanly deleted',
        res.tied_count > 0
          ? `Removed ${res.deleted_count} record(s) and ${res.tied_count} tied record(s) with no residue.`
          : `Removed ${res.deleted_count} record(s) and tied audit entries.`,
      );
    },
    onError: (error) => {
      toast.error('Deletion failed', error instanceof Error ? error.message : 'Could not delete records.');
    },
  });

  const purgeMutation = useMutation({
    mutationFn: ({ scope, confirm }: { scope: PurgeScope; confirm: string }) =>
      adminPurgeOperationalData(scope, confirm),
    onSuccess: async (res) => {
      await invalidateEverything();
      setSelectedIds(new Set());
      setShowPurgeModal(false);
      setPurgeConfirmText('');
      toast.success(
        'Test data purged cleanly',
        `Removed ${res.total_deleted} record(s) cleanly. Staff accounts, devices & settings were preserved.`,
      );
    },
    onError: (error) => {
      toast.error('Purge failed', error instanceof Error ? error.message : 'Could not purge records.');
    },
  });

  const filteredRows = useMemo(() => {
    const rows = recordsQuery.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.title.toLowerCase().includes(q) ||
        row.subtitle.toLowerCase().includes(q) ||
        row.badge.toLowerCase().includes(q) ||
        row.id.toLowerCase().includes(q),
    );
  }, [recordsQuery.data, search]);

  const activeMeta = ENTITY_OPTIONS.find((opt) => opt.id === entity)!;
  const activePurgeMeta = PURGE_SCOPES.find((opt) => opt.value === purgeScope)!;
  const allVisibleSelected =
    filteredRows.length > 0 && filteredRows.every((row) => selectedIds.has(row.id));

  const switchEntity = (next: BrowseEntity) => {
    setEntity(next);
    setSearch('');
    setSelectedIds(new Set());
  };

  const toggleRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const row of filteredRows) next.delete(row.id);
      } else {
        for (const row of filteredRows) next.add(row.id);
      }
      return next;
    });
  };

  const selectedList = Array.from(selectedIds);

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-[15px] font-semibold">
                <Database className="h-4 w-4 text-primary" />
                Global Record Deletion
              </h2>
              <p className="text-xs text-text-muted">{activeMeta.cascadeNote}</p>
            </div>
            {selectedList.length > 0 && (
              <Button
                variant="danger"
                size="sm"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={() => setPendingDeleteIds(selectedList)}
              >
                Delete Selected ({selectedList.length})
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Category Pills */}
          <div className="flex flex-wrap gap-1.5">
            {ENTITY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => switchEntity(opt.id)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  entity === opt.id
                    ? 'border-primary bg-primary text-white shadow-xs'
                    : 'border-border bg-surface text-text-secondary hover:bg-surface-hover hover:text-text-primary'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-[220px] flex-1 max-w-sm">
              <Input
                placeholder={`Search ${activeMeta.label.toLowerCase()}…`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                leftIcon={<Search className="h-3.5 w-3.5" />}
              />
            </div>
            {filteredRows.length > 0 && (
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-text-secondary">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded accent-primary"
                  checked={allVisibleSelected}
                  onChange={toggleAllVisible}
                />
                Select all visible ({filteredRows.length})
              </label>
            )}
          </div>

          {recordsQuery.error && (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-2.5 text-sm text-danger">
              Could not load records: {recordsQuery.error instanceof Error ? recordsQuery.error.message : 'Please retry.'}
            </p>
          )}

          {recordsQuery.isPending ? (
            <p className="py-4 text-sm text-text-secondary">Loading {activeMeta.label.toLowerCase()}…</p>
          ) : filteredRows.length === 0 ? (
            <p className="py-6 text-center text-sm text-text-secondary">
              No {activeMeta.label.toLowerCase()} records found.
            </p>
          ) : (
            <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1 scrollbar-thin">
              {filteredRows.map((row: AdminRecordSummary) => {
                const checked = selectedIds.has(row.id);
                return (
                  <div
                    key={row.id}
                    className={`flex items-center justify-between gap-3 rounded-lg border p-2.5 transition-colors ${
                      checked ? 'border-danger/40 bg-danger/5' : 'border-border bg-surface-muted'
                    }`}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        className="mt-1 h-4 w-4 shrink-0 rounded accent-primary"
                        checked={checked}
                        onChange={() => toggleRow(row.id)}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[13px] font-semibold text-text-primary">{row.title}</span>
                          <Badge variant={row.badgeVariant}>{row.badge}</Badge>
                        </div>
                        <p className="truncate text-xs text-text-secondary">{row.subtitle}</p>
                        <p className="text-[11px] text-text-muted">
                          {dateFormat.format(new Date(row.at))} · ID {row.id.slice(0, 8)}
                        </p>
                      </div>
                    </label>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 text-danger hover:bg-danger/10 hover:text-danger"
                      leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                      onClick={() => setPendingDeleteIds([row.id])}
                    >
                      Delete
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Clean Bulk Test-Data Purge Card */}
      <Card className="border-danger/30">
        <CardHeader className="bg-danger/5">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-danger">
            <AlertTriangle className="h-4 w-4" />
            Clean Pre-Launch / Category Data Purge
          </h2>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <Select
              label="Purge scope"
              value={purgeScope}
              onChange={(e) => setPurgeScope(e.target.value as PurgeScope)}
              options={PURGE_SCOPES.map((s) => ({ value: s.value, label: s.label }))}
            />
            <Button
              variant="danger"
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() => {
                setPurgeConfirmText('');
                setShowPurgeModal(true);
              }}
            >
              Purge Scope…
            </Button>
          </div>
          <p className="text-xs text-text-secondary">{activePurgeMeta.description}</p>
        </CardContent>
      </Card>

      {/* Modal: Targeted Record Deletion Confirmation */}
      <Modal
        isOpen={pendingDeleteIds !== null}
        onClose={() => !deleteMutation.isPending && setPendingDeleteIds(null)}
        title={`Delete ${pendingDeleteIds?.length ?? 0} ${activeMeta.label.toLowerCase()} record(s)?`}
        size="sm"
        closeOnOverlayClick={!deleteMutation.isPending}
      >
        <div className="space-y-3">
          <p className="text-sm text-text-secondary">
            This permanently deletes the selected record(s) and cleans tied dependencies and audit log residues. This cannot be undone.
          </p>
          <p className="rounded-lg border border-border bg-surface-muted p-2.5 text-xs text-text-secondary">
            {activeMeta.cascadeNote}
          </p>
          {entity === 'visits' && (
            <label className="flex items-start gap-2 rounded-lg border border-border p-2.5 text-xs">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded accent-primary"
                checked={deleteOrphanVisitors}
                onChange={(e) => setDeleteOrphanVisitors(e.target.checked)}
              />
              <span>
                Also delete linked visitor profile if no other visits remain (recommended for clearing test data cleanly).
              </span>
            </label>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" disabled={deleteMutation.isPending} onClick={() => setPendingDeleteIds(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() =>
                pendingDeleteIds &&
                deleteMutation.mutate({
                  entity,
                  ids: pendingDeleteIds,
                  deleteOrphanVisitors,
                })
              }
            >
              Permanently Delete
            </Button>
          </div>
        </div>
      </Modal>

      {/* Modal: Bulk Scope Purge Confirmation */}
      <Modal
        isOpen={showPurgeModal}
        onClose={() => !purgeMutation.isPending && setShowPurgeModal(false)}
        title="Confirm Clean Data Purge"
        size="sm"
        closeOnOverlayClick={!purgeMutation.isPending}
      >
        <div className="space-y-3">
          <p className="text-sm font-medium text-danger">{activePurgeMeta.label}</p>
          <p className="text-xs text-text-secondary">{activePurgeMeta.description}</p>
          <Input
            label="Type PURGE to confirm"
            placeholder="PURGE"
            value={purgeConfirmText}
            onChange={(e) => setPurgeConfirmText(e.target.value)}
            autoCapitalize="characters"
          />
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="ghost" disabled={purgeMutation.isPending} onClick={() => setShowPurgeModal(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={purgeMutation.isPending}
              disabled={purgeConfirmText.trim() !== 'PURGE'}
              leftIcon={<Trash2 className="h-4 w-4" />}
              onClick={() => purgeMutation.mutate({ scope: purgeScope, confirm: purgeConfirmText.trim() })}
            >
              Confirm Purge
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
