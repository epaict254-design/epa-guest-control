import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BarChart3, Download, FileText, Shield, Users } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Tabs, TabPanel } from '@/components/ui/Tabs';
import { toast } from '@/components/ui/Toast';
import { getManagerDashboard, getManagerReport, listManagerAuditEntries, type ManagerReport } from '@/services/manager';

const dateFormat = new Intl.DateTimeFormat('en-KE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Africa/Nairobi',
});
const maxReportDate = new Date().toISOString().slice(0, 10);

function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (rows.length === 0) {
    toast.info('No report data', 'There are no records for this report and date range.');
    return;
  }
  const columns = Array.from(new Set(rows.flatMap((row) => Object.keys(row))));
  const escape = (value: unknown) => {
    const text = value === null || value === undefined
      ? ''
      : typeof value === 'object'
        ? JSON.stringify(value)
        : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };
  const content = [columns.map(escape).join(','), ...rows.map((row) => columns.map((column) => escape(row[column])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function defaultFromDate() {
  return new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function ManagerPage() {
  const [activeTab, setActiveTab] = useState('overview');
  const [fromDate, setFromDate] = useState(defaultFromDate);
  const dashboardQuery = useQuery({ queryKey: ['manager', 'dashboard'], queryFn: getManagerDashboard });
  const auditQuery = useQuery({ queryKey: ['manager', 'audit'], queryFn: listManagerAuditEntries, enabled: activeTab === 'audit' });
  const dashboard = dashboardQuery.data;

  const exportReport = async (report: ManagerReport, label: string) => {
    try {
      const rows = await getManagerReport(report, fromDate);
      downloadCsv(`${report}-${fromDate}-to-present.csv`, rows);
    } catch (error) {
      toast.error(`Could not export ${label.toLowerCase()}`, error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const metricCards = [
    { label: 'Visitors Today', value: dashboard?.visitorsToday, icon: <Users className="h-6 w-6 text-primary" /> },
    { label: 'Currently Inside', value: dashboard?.currentlyInside, icon: <Users className="h-6 w-6 text-primary" /> },
    { label: 'Pending Staff Items', value: dashboard?.pendingItems, icon: <AlertTriangle className="h-6 w-6 text-warning" /> },
    { label: 'Open Exceptions', value: dashboard?.openExceptions, icon: <AlertTriangle className="h-6 w-6 text-danger" /> },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-text-primary sm:text-2xl">Manager Dashboard</h1>
          <p className="text-sm text-text-secondary">Live reports, exceptions, and audit overview</p>
        </div>
        <Badge variant="secondary" dot>Manager</Badge>
      </div>

      {dashboardQuery.error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-danger">
          Could not load manager dashboard: {dashboardQuery.error instanceof Error ? dashboardQuery.error.message : 'Please retry.'}
        </p>
      )}

      <Tabs tabs={[
        { id: 'overview', label: 'Overview', icon: <BarChart3 className="h-4 w-4" /> },
        { id: 'reports', label: 'Reports', icon: <FileText className="h-4 w-4" /> },
        { id: 'exceptions', label: 'Exceptions', icon: <AlertTriangle className="h-4 w-4" />, count: dashboard?.openExceptions },
        { id: 'audit', label: 'Audit Logs', icon: <Shield className="h-4 w-4" /> },
      ]} activeTab={activeTab} onChange={setActiveTab} />

      <TabPanel id="overview" activeTab={activeTab}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {metricCards.map((metric) => (
            <Card key={metric.label} className="p-3.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-text-secondary">{metric.label}</p>
                  <p className="text-xl font-bold text-text-primary">
                    {dashboardQuery.isPending ? '—' : metric.value ?? '—'}
                  </p>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">{metric.icon}</div>
              </div>
            </Card>
          ))}
        </div>
        <Card className="mt-4">
          <CardHeader><h2 className="text-[15px] font-semibold">Recent Exceptions</h2></CardHeader>
          <CardContent>
            {(dashboard?.exceptions ?? []).slice(0, 8).map((exception) => (
              <div key={`${exception.type}-${exception.id}`} className="flex flex-col justify-between gap-2 border-b border-border py-3 last:border-0 sm:flex-row sm:items-center">
                <div>
                  <p className="font-medium">{exception.label}</p>
                  <p className="text-sm text-text-muted">{exception.detail}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-text-muted">{dateFormat.format(new Date(exception.at))}</span>
                  <Badge variant={exception.type === 'pending_item' ? 'warning' : 'danger'}>
                    {exception.type === 'overstay' ? 'Overstay' : exception.type === 'asset_overdue' ? 'Overdue Asset' : 'Pending'}
                  </Badge>
                </div>
              </div>
            ))}
            {!dashboardQuery.isPending && !dashboardQuery.error && dashboard?.exceptions.length === 0 && (
              <p className="text-sm text-text-secondary">No open exceptions.</p>
            )}
          </CardContent>
        </Card>
      </TabPanel>

      <TabPanel id="reports" activeTab={activeTab}>
        <Card>
          <CardHeader>
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <h2 className="text-[15px] font-semibold">Operational Reports</h2>
                <p className="text-xs text-text-secondary">CSV exports use records from the selected date onward.</p>
              </div>
              <Input label="From date (EAT)" type="date" value={fromDate} max={maxReportDate} onChange={(event) => setFromDate(event.target.value)} />
            </div>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {([
              ['visitors', 'Visitor Log Report', 'Arrivals, clearances, and releases'],
              ['issued_items', 'Staff Item Report', 'Issued items and authorisation status'],
              ['personal_items', 'Personal Items Report', 'Personal items logged and returned at the gate'],
              ['asset_passes', 'Asset Movement Report', 'Hotel assets out for repair, hire, disposal & vendor gear'],
              ['handovers', 'Shift Handover Report', 'Shift snapshots and sign-off status'],
            ] as const).map(([report, label, description]) => (
              <div key={report} className="flex items-center justify-between gap-4 rounded-lg border border-border p-4">
                <div>
                  <h3 className="font-semibold">{label}</h3>
                  <p className="text-sm text-text-muted">{description}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<Download className="h-4 w-4" />}
                  disabled={!fromDate || fromDate > maxReportDate}
                  onClick={() => void exportReport(report, label)}
                >
                  CSV
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      </TabPanel>

      <TabPanel id="exceptions" activeTab={activeTab}>
        <Card>
          <CardHeader><h2 className="text-[15px] font-semibold">Current Exceptions</h2></CardHeader>
          <CardContent>
            {(dashboard?.exceptions ?? []).map((exception) => (
              <div key={`${exception.type}-${exception.id}`} className="flex flex-col justify-between gap-3 border-b border-border py-4 last:border-0 sm:flex-row sm:items-center">
                <div>
                  <p className="font-medium">{exception.label}</p>
                  <p className="text-sm text-text-muted">{exception.detail}</p>
                  <p className="mt-1 text-xs text-text-muted">{dateFormat.format(new Date(exception.at))}</p>
                </div>
                <Badge variant={exception.type === 'pending_item' ? 'warning' : 'danger'} dot>
                  {exception.type === 'overstay'
                    ? 'Action required'
                    : exception.type === 'asset_overdue'
                      ? 'Asset overdue'
                      : 'Supervisor review'}
                </Badge>
              </div>
            ))}
            {!dashboardQuery.isPending && !dashboardQuery.error && dashboard?.exceptions.length === 0 && (
              <p className="text-sm text-text-secondary">No current exceptions require attention.</p>
            )}
          </CardContent>
        </Card>
      </TabPanel>

      <TabPanel id="audit" activeTab={activeTab}>
        <Card>
          <CardHeader><h2 className="text-[15px] font-semibold">Audit Log (Read-only)</h2></CardHeader>
          <CardContent>
            {auditQuery.error && <p role="alert" className="mb-3 text-danger">Could not load audit log: {auditQuery.error instanceof Error ? auditQuery.error.message : 'Please retry.'}</p>}
            {auditQuery.isPending ? <p className="text-sm text-text-secondary">Loading audit log…</p> : (
              <div className="space-y-2">
                {(auditQuery.data ?? []).map((entry) => (
                  <div key={entry.id} className="flex flex-col gap-2 rounded-xl border border-border bg-surface-muted p-3 sm:flex-row sm:items-center">
                    <span className="text-xs text-text-muted sm:w-40">{dateFormat.format(new Date(entry.at))}</span>
                    <span className="font-mono text-xs text-text-muted sm:w-28">{entry.actor_id?.slice(0, 8) ?? 'System'}</span>
                    <Badge variant="gray">{entry.action}</Badge>
                    <span className="text-sm text-text-secondary">{entry.table_name}{entry.record_id ? ` · ${entry.record_id.slice(0, 8)}` : ''}</span>
                  </div>
                ))}
                {auditQuery.data?.length === 0 && !auditQuery.error && <p className="text-sm text-text-secondary">No audit entries found.</p>}
              </div>
            )}
          </CardContent>
        </Card>
      </TabPanel>
    </div>
  );
}
