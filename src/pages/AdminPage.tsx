import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, Plus, Settings, Shield, Trash2, UserPlus } from 'lucide-react';
import { AdminDataManager } from '@/components/AdminDataManager';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Tabs, TabPanel } from '@/components/ui/Tabs';
import { toast } from '@/components/ui/Toast';
import { useAuthStore } from '@/services/auth';
import {
  addAdminDevice,
  adminDeleteRecords,
  getAdminSettings,
  inviteAdminStaff,
  listAdminDevices,
  listAdminProfiles,
  saveAdminSettings,
  setAdminDeviceActive,
  updateAdminProfile,
  type AdminDevice,
  type AdminProfile,
  type AdminSettings,
} from '@/services/admin';
import type { UserRole } from '@/types';

const roleOptions = [
  { value: 'gate_officer', label: 'Gate Officer' },
  { value: 'receptionist', label: 'Receptionist' },
  { value: 'supervisor', label: 'Supervisor' },
  { value: 'manager', label: 'Manager' },
  { value: 'ict_admin', label: 'ICT Admin' },
];

const rolePermissions = [
  ['Log Visitor Arrivals', true, false, false, true, true],
  ['Release Visitors', true, false, false, true, true],
  ['View All Visitors', false, true, false, true, true],
  ['Clear/Undo Visitors', false, true, false, true, false],
  ['Request Staff Items', true, true, true, true, false],
  ['Authorise Staff Items', false, false, true, true, false],
  ['Release Staff Items', true, false, false, true, true],
  ['Personal Items Custody', true, false, false, false, false],
  ['Hotel Asset Passes (Authorise & Confirm Return)', false, false, true, true, true],
  ['Gate Asset Movement (Release, Return & Vendor Gear)', true, false, false, true, true],
  ['Shift Handover', true, true, false, true, true],
  ['View Reports & Audit Logs', false, false, false, true, true],
  ['Manage Users, Devices, Settings & Data Cleanup', false, false, false, false, true],
  ['Override Status', false, false, false, true, false],
] as const;

const formatDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : 'Never';

function SettingsEditor({ initial, onSave, saving }: {
  initial: AdminSettings;
  onSave: (settings: AdminSettings) => void;
  saving: boolean;
}) {
  const [settings, setSettings] = useState(initial);

  const update = <K extends keyof AdminSettings>(key: K, value: AdminSettings[K]) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };
  const updateInteger = (key: 'alert_lead_minutes' | 'overstay_minutes' | 'record_retention_days', value: string) => {
    update(key, value === '' ? 0 : Number(value));
  };

  return (
    <Card>
      <CardHeader><h2 className="text-[15px] font-semibold">System Settings</h2></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Hotel Name" value={settings.hotel_name} onChange={(event) => update('hotel_name', event.target.value)} required maxLength={120} />
          <Select label="Timezone" value={settings.timezone} onChange={(event) => update('timezone', event.target.value)} options={[
            { value: 'Africa/Nairobi', label: 'Africa/Nairobi (EAT)' },
            { value: 'UTC', label: 'UTC' },
          ]} />
          <Input label="Reception Shift Time" type="time" value={settings.reception_shift_time.slice(0, 5)} onChange={(event) => update('reception_shift_time', event.target.value)} required />
          <Input label="Gate Shift Time" type="time" value={settings.gate_shift_time.slice(0, 5)} onChange={(event) => update('gate_shift_time', event.target.value)} required />
          <Input label="Pre-Shift Reminder (minutes)" type="number" min={0} value={settings.alert_lead_minutes} onChange={(event) => updateInteger('alert_lead_minutes', event.target.value)} required />
          <Input label="Overstay Threshold (minutes)" type="number" min={1} value={settings.overstay_minutes} onChange={(event) => updateInteger('overstay_minutes', event.target.value)} required />
          <Input label="Record Retention (days)" type="number" min={1} value={settings.record_retention_days} onChange={(event) => updateInteger('record_retention_days', event.target.value)} required />
        </div>
        <Button
          loading={saving}
          disabled={!settings.hotel_name.trim() || settings.alert_lead_minutes < 0 || settings.overstay_minutes < 1 || settings.record_retention_days < 1}
          onClick={() => onSave({
            ...settings,
            reception_shift_time: settings.reception_shift_time.length === 5 ? `${settings.reception_shift_time}:00` : settings.reception_shift_time,
            gate_shift_time: settings.gate_shift_time.length === 5 ? `${settings.gate_shift_time}:00` : settings.gate_shift_time,
          })}
        >
          Save Settings
        </Button>
      </CardContent>
    </Card>
  );
}

export function AdminPage() {
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((state) => state.user?.id);
  const [activeTab, setActiveTab] = useState('users');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showDeviceModal, setShowDeviceModal] = useState(false);
  const [editingProfile, setEditingProfile] = useState<AdminProfile | null>(null);
  const [profileRole, setProfileRole] = useState<UserRole>('gate_officer');
  const [profileDepartment, setProfileDepartment] = useState('');
  const [profileActive, setProfileActive] = useState(true);
  const [inviteForm, setInviteForm] = useState({ email: '', fullName: '', role: 'gate_officer' as UserRole, department: '', phone: '' });
  const [deviceForm, setDeviceForm] = useState({ name: '', location: 'main_gate' as AdminDevice['location'] });
  const [deletingDevice, setDeletingDevice] = useState<AdminDevice | null>(null);

  const profilesQuery = useQuery({ queryKey: ['admin', 'profiles'], queryFn: listAdminProfiles, enabled: activeTab === 'users' });
  const devicesQuery = useQuery({ queryKey: ['admin', 'devices'], queryFn: listAdminDevices, enabled: activeTab === 'devices' });
  const settingsQuery = useQuery({ queryKey: ['admin', 'settings'], queryFn: getAdminSettings, enabled: activeTab === 'settings' });

  const invalidateAdmin = async (key: 'profiles' | 'devices' | 'settings') => {
    await queryClient.invalidateQueries({ queryKey: ['admin', key] });
  };
  const inviteMutation = useMutation({
    mutationFn: inviteAdminStaff,
    onSuccess: async () => {
      await invalidateAdmin('profiles');
      setShowInviteModal(false);
      setInviteForm({ email: '', fullName: '', role: 'gate_officer', department: '', phone: '' });
      toast.success('Invitation sent', 'The staff member can set their password from the email invitation.');
    },
    onError: (error) => toast.error('Could not invite staff member', error instanceof Error ? error.message : 'Please try again.'),
  });
  const profileMutation = useMutation({
    mutationFn: ({ profile, updates }: { profile: AdminProfile; updates: { role: UserRole; department: string; active: boolean } }) => updateAdminProfile(profile, updates),
    onSuccess: async () => {
      await invalidateAdmin('profiles');
      setEditingProfile(null);
      toast.success('Staff access updated', 'Role, department, and active status were saved.');
    },
    onError: (error) => toast.error('Could not update staff access', error instanceof Error ? error.message : 'Please try again.'),
  });
  const deviceMutation = useMutation({
    mutationFn: ({ name, location }: { name: string; location: AdminDevice['location'] }) => addAdminDevice(name, location),
    onSuccess: async () => {
      await invalidateAdmin('devices');
      setDeviceForm({ name: '', location: 'main_gate' });
      setShowDeviceModal(false);
      toast.success('Device registered', 'The device is now available to its assigned station.');
    },
    onError: (error) => toast.error('Could not register device', error instanceof Error ? error.message : 'Please try again.'),
  });
  const deviceStatusMutation = useMutation({
    mutationFn: ({ device, active }: { device: AdminDevice; active: boolean }) => setAdminDeviceActive(device.id, active),
    onSuccess: async () => {
      await invalidateAdmin('devices');
      toast.success('Device status updated');
    },
    onError: (error) => toast.error('Could not update device', error instanceof Error ? error.message : 'Please try again.'),
  });
  const deleteDeviceMutation = useMutation({
    mutationFn: (deviceId: string) => adminDeleteRecords({ entity: 'devices', ids: [deviceId] }),
    onSuccess: async () => {
      await Promise.all([
        invalidateAdmin('devices'),
        queryClient.invalidateQueries({ queryKey: ['gate', 'devices'] }),
        queryClient.invalidateQueries({ queryKey: ['reception', 'devices'] }),
        queryClient.invalidateQueries({ queryKey: ['manager'] }),
      ]);
      setDeletingDevice(null);
      toast.success('Device deleted', 'The device and its tied audit entries were removed.');
    },
    onError: (error) => toast.error('Could not delete device', error instanceof Error ? error.message : 'Please try again.'),
  });
  const settingsMutation = useMutation({
    mutationFn: saveAdminSettings,
    onSuccess: async () => {
      await invalidateAdmin('settings');
      await queryClient.invalidateQueries({ queryKey: ['manager', 'dashboard'] });
      toast.success('Settings saved', 'System settings were updated.');
    },
    onError: (error) => toast.error('Could not save settings', error instanceof Error ? error.message : 'Please try again.'),
  });

  const roleBadge = (role: UserRole) => role === 'ict_admin' ? 'secondary' : role === 'manager' ? 'danger' : 'primary';
  const roleDisplay = (role: UserRole) => role.replace('_', ' ');
  const showError = (error: unknown, subject: string) => {
    if (!error) return null;
    return (
      <p role="alert" className="mb-3 rounded-lg border border-danger/30 bg-danger/10 p-3 text-danger">
        Could not load {subject}: {error instanceof Error ? error.message : 'Please retry.'}
      </p>
    );
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-text-primary sm:text-2xl">ICT Administration</h1>
          <p className="text-sm text-text-secondary">Manage staff access, devices, and persisted system settings</p>
        </div>
        <Badge variant="secondary" dot>ICT Admin</Badge>
      </div>

      <Tabs tabs={[
        { id: 'users', label: 'Users', icon: <UserPlus className="h-4 w-4" /> },
        { id: 'roles', label: 'Roles & Permissions', icon: <Shield className="h-4 w-4" /> },
        { id: 'devices', label: 'Devices', icon: <Settings className="h-4 w-4" /> },
        { id: 'data', label: 'Data Management', icon: <Database className="h-4 w-4" /> },
        { id: 'reference', label: 'Reference Data', icon: <Settings className="h-4 w-4" /> },
        { id: 'settings', label: 'System Settings', icon: <Settings className="h-4 w-4" /> },
      ]} activeTab={activeTab} onChange={setActiveTab} />

      <TabPanel id="users" activeTab={activeTab}>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold">Staff Accounts</h2>
          <Button onClick={() => setShowInviteModal(true)} leftIcon={<Plus className="h-4 w-4" />}>Invite Staff</Button>
        </div>
        {showError(profilesQuery.error, 'staff accounts')}
        <Card>
          <CardContent>
            {profilesQuery.isPending ? <p className="text-sm text-text-secondary">Loading staff accounts…</p> : (
              <div className="overflow-x-auto">
                <table className="table min-w-[780px]">
                  <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Status</th><th>Last Login</th><th>Action</th></tr></thead>
                  <tbody>
                    {(profilesQuery.data ?? []).map((profile) => (
                      <tr key={profile.profile_id}>
                        <td className="font-medium">{profile.full_name}</td>
                        <td>{profile.email}</td>
                        <td><Badge variant={roleBadge(profile.role)}>{roleDisplay(profile.role)}</Badge></td>
                        <td>{profile.department ?? '—'}</td>
                        <td><Badge variant={profile.active ? 'success' : 'danger'} dot>{profile.active ? 'Active' : 'Inactive'}</Badge></td>
                        <td>{formatDate(profile.last_sign_in_at)}</td>
                        <td>
                          {profile.profile_id === currentUserId ? (
                            <span className="text-xs text-text-muted">Current account</span>
                          ) : (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setEditingProfile(profile);
                                setProfileRole(profile.role);
                                setProfileDepartment(profile.department ?? '');
                                setProfileActive(profile.active);
                              }}
                            >
                              Edit access
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {profilesQuery.data?.length === 0 && !profilesQuery.error && (
                      <tr><td colSpan={7} className="text-center text-text-muted">No staff profiles found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </TabPanel>

      <TabPanel id="roles" activeTab={activeTab}>
        <Card>
          <CardHeader><h2 className="text-[15px] font-semibold">Role Permissions</h2></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="table min-w-[760px]">
                <thead><tr><th>Permission</th><th>Gate</th><th>Reception</th><th>Supervisor</th><th>Manager</th><th>ICT Admin</th></tr></thead>
                <tbody>
                  {rolePermissions.map(([permission, gate, reception, supervisor, manager, admin]) => (
                    <tr key={permission}>
                      <td className="font-medium">{permission}</td>
                      {[gate, reception, supervisor, manager, admin].map((allowed, index) => (
                        <td key={index}><Badge variant={allowed ? 'success' : 'gray'} dot>{allowed ? 'Yes' : 'No'}</Badge></td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </TabPanel>

      <TabPanel id="devices" activeTab={activeTab}>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-semibold">Registered Devices</h2>
          <Button onClick={() => setShowDeviceModal(true)} leftIcon={<Plus className="h-4 w-4" />}>Register Device</Button>
        </div>
        {showError(devicesQuery.error, 'devices')}
        <Card>
          <CardContent>
            {devicesQuery.isPending ? <p className="text-sm text-text-secondary">Loading devices…</p> : (
              <div className="overflow-x-auto">
                <table className="table min-w-[600px]">
                  <thead><tr><th>Device</th><th>Station</th><th>Last Seen</th><th>Status</th><th>Action</th></tr></thead>
                  <tbody>
                    {(devicesQuery.data ?? []).map((device) => (
                      <tr key={device.id}>
                        <td className="font-medium">{device.name}</td>
                        <td>{device.location === 'main_gate' ? 'Main Gate' : 'Reception'}</td>
                        <td>{formatDate(device.last_seen)}</td>
                        <td><Badge variant={device.active ? 'success' : 'danger'} dot>{device.active ? 'Active' : 'Inactive'}</Badge></td>
                        <td>
                          <div className="flex items-center gap-2">
                            <Button
                              variant={device.active ? 'outline' : 'primary'}
                              size="sm"
                              loading={deviceStatusMutation.isPending && deviceStatusMutation.variables?.device.id === device.id}
                              disabled={deviceStatusMutation.isPending}
                              onClick={() => deviceStatusMutation.mutate({ device, active: !device.active })}
                            >
                              {device.active ? 'Deactivate' : 'Activate'}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-danger hover:bg-danger/10 hover:text-danger"
                              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                              onClick={() => setDeletingDevice(device)}
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {devicesQuery.data?.length === 0 && !devicesQuery.error && (
                      <tr><td colSpan={5} className="text-center text-text-muted">No registered devices found.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </TabPanel>

      <TabPanel id="data" activeTab={activeTab}>
        <AdminDataManager />
      </TabPanel>

      <TabPanel id="reference" activeTab={activeTab}>
        <Card>
          <CardHeader><h2 className="text-[15px] font-semibold">Reference Data</h2></CardHeader>
          <CardContent className="space-y-3 text-sm text-text-secondary">
            <p>Visit purposes and arrival modes are currently validated by database constraints and are not stored in editable reference-data tables.</p>
            <p>Changes to those options require an audited database migration so existing visit records remain valid. No mock add/edit controls are shown here.</p>
          </CardContent>
        </Card>
      </TabPanel>

      <TabPanel id="settings" activeTab={activeTab}>
        {showError(settingsQuery.error, 'system settings')}
        {settingsQuery.isPending ? (
          <Card><CardContent><p className="text-sm text-text-secondary">Loading system settings…</p></CardContent></Card>
        ) : settingsQuery.data ? (
          <SettingsEditor key={settingsQuery.data.id} initial={settingsQuery.data} onSave={(settings) => settingsMutation.mutate(settings)} saving={settingsMutation.isPending} />
        ) : null}
      </TabPanel>

      <Modal isOpen={showInviteModal} onClose={() => !inviteMutation.isPending && setShowInviteModal(false)} title="Invite Staff Member" size="lg">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            inviteMutation.mutate(inviteForm);
          }}
        >
          <p className="text-sm text-text-secondary">An email invitation will let the staff member set their own password. No password or PIN is collected here.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Email" type="email" autoComplete="email" value={inviteForm.email} onChange={(event) => setInviteForm({ ...inviteForm, email: event.target.value })} required />
            <Input label="Full Name" value={inviteForm.fullName} onChange={(event) => setInviteForm({ ...inviteForm, fullName: event.target.value })} required minLength={2} maxLength={120} />
            <Select label="Role" value={inviteForm.role} onChange={(event) => setInviteForm({ ...inviteForm, role: event.target.value as UserRole })} options={roleOptions} />
            <Input label="Department" value={inviteForm.department} onChange={(event) => setInviteForm({ ...inviteForm, department: event.target.value })} required maxLength={120} />
            <Input label="Phone (optional)" type="tel" placeholder="+254700000000" value={inviteForm.phone} onChange={(event) => setInviteForm({ ...inviteForm, phone: event.target.value })} pattern="^\+254[1-9][0-9]{8}$" />
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" disabled={inviteMutation.isPending} onClick={() => setShowInviteModal(false)}>Cancel</Button>
            <Button type="submit" loading={inviteMutation.isPending}>Send Invitation</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={editingProfile !== null} onClose={() => !profileMutation.isPending && setEditingProfile(null)} title="Edit Staff Access">
        {editingProfile && (
          <div className="space-y-4">
            <p className="text-sm text-text-secondary">{editingProfile.full_name} · {editingProfile.email}</p>
            <Select label="Role" value={profileRole} onChange={(event) => setProfileRole(event.target.value as UserRole)} options={roleOptions} />
            <Input label="Department" value={profileDepartment} onChange={(event) => setProfileDepartment(event.target.value)} maxLength={120} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={profileActive} onChange={(event) => setProfileActive(event.target.checked)} />
              Staff account active
            </label>
            <div className="flex justify-end gap-3">
              <Button variant="ghost" disabled={profileMutation.isPending} onClick={() => setEditingProfile(null)}>Cancel</Button>
              <Button
                loading={profileMutation.isPending}
                onClick={() => profileMutation.mutate({
                  profile: editingProfile,
                  updates: { role: profileRole, department: profileDepartment, active: profileActive },
                })}
              >
                Save Access
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={showDeviceModal} onClose={() => !deviceMutation.isPending && setShowDeviceModal(false)} title="Register Device">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            deviceMutation.mutate(deviceForm);
          }}
        >
          <Input label="Device Name" value={deviceForm.name} onChange={(event) => setDeviceForm({ ...deviceForm, name: event.target.value })} required maxLength={120} />
          <Select label="Station" value={deviceForm.location} onChange={(event) => setDeviceForm({ ...deviceForm, location: event.target.value as AdminDevice['location'] })} options={[
            { value: 'main_gate', label: 'Main Gate' },
            { value: 'reception', label: 'Reception' },
          ]} />
          <div className="flex justify-end gap-3">
            <Button type="button" variant="ghost" disabled={deviceMutation.isPending} onClick={() => setShowDeviceModal(false)}>Cancel</Button>
            <Button type="submit" loading={deviceMutation.isPending}>Register Device</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={deletingDevice !== null} onClose={() => !deleteDeviceMutation.isPending && setDeletingDevice(null)} title="Delete Device" size="sm">
        {deletingDevice && (
          <div className="space-y-3">
            <p className="text-sm text-text-secondary">
              Delete <strong>{deletingDevice.name}</strong>? Any device references in audit logs or asset passes will be cleared cleanly.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" disabled={deleteDeviceMutation.isPending} onClick={() => setDeletingDevice(null)}>Cancel</Button>
              <Button variant="danger" loading={deleteDeviceMutation.isPending} leftIcon={<Trash2 className="h-4 w-4" />} onClick={() => deleteDeviceMutation.mutate(deletingDevice.id)}>
                Delete Device
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
