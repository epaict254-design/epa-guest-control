import { Card, CardHeader, CardContent, CardFooter } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuthStore } from '@/services/auth';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { User, Save } from 'lucide-react';
import { useState } from 'react';
import { toast } from '@/components/ui/Toast';
import { cn } from '@/utils/helpers';

const profileSchema = z.object({
  displayName: z.string().min(2, 'Name too short'),
  phoneNumber: z.string().optional(),
  email: z.string().email('Invalid email'),
});

type ProfileForm = z.infer<typeof profileSchema>;

export function ProfilePage() {
  const { profile, updateUserProfile } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'preferences'>('profile');
  const [isLoading, setIsLoading] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  const { register: registerProfile, handleSubmit: handleSubmitProfile, formState: { errors: profileErrors } } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      displayName: profile?.displayName || '',
      phoneNumber: profile?.phoneNumber || '',
      email: profile?.email || '',
    },
  });

  const onSubmitProfile = async (data: ProfileForm) => {
    setIsLoading(true);
    try {
      await updateUserProfile(profile!.uid, { displayName: data.displayName, phoneNumber: data.phoneNumber });
      toast.success('Profile updated', 'Your profile has been saved');
    } catch (error: any) {
      toast.error('Update failed', error.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-text-primary">Profile & Settings</h1>
          <p className="text-text-secondary">Manage your account and preferences</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
              <User className="w-8 h-8 text-primary" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">{profile?.displayName}</h2>
              <p className="text-sm text-text-muted capitalize">{profile?.role.replace('_', ' ')}</p>
              <p className="text-xs text-text-muted">{profile?.email}</p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="border-b border-border mb-4" role="tablist">
            <button
              role="tab"
              aria-selected={activeTab === 'profile'}
              onClick={() => setActiveTab('profile')}
              className={cn('px-4 py-2 text-sm font-medium border-b-2 transition-colors', activeTab === 'profile' ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text-primary')}
            >
              Profile
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'security'}
              onClick={() => setActiveTab('security')}
              className={cn('px-4 py-2 text-sm font-medium border-b-2 transition-colors', activeTab === 'security' ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text-primary')}
            >
              Security
            </button>
            <button
              role="tab"
              aria-selected={activeTab === 'preferences'}
              onClick={() => setActiveTab('preferences')}
              className={cn('px-4 py-2 text-sm font-medium border-b-2 transition-colors', activeTab === 'preferences' ? 'border-primary text-primary' : 'border-transparent text-text-muted hover:text-text-primary')}
            >
              Preferences
            </button>
          </div>

          {activeTab === 'profile' && (
            <form onSubmit={handleSubmitProfile(onSubmitProfile)} className="space-y-4">
              <Input {...registerProfile('displayName')} label="Full Name" error={profileErrors.displayName?.message} />
              <Input {...registerProfile('email')} label="Email" type="email" disabled />
              <Input {...registerProfile('phoneNumber')} label="Phone Number" placeholder="+254700000000" error={profileErrors.phoneNumber?.message} />
              <CardFooter>
                <Button type="submit" loading={isLoading} leftIcon={<Save className="w-4 h-4" />}>Save Changes</Button>
              </CardFooter>
            </form>
          )}

          {activeTab === 'security' && (
            <div className="space-y-6">
              <div className="p-4 bg-primary/5 border border-primary/20 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium">Quick-Switch PIN</h3>
                    <p className="text-sm text-text-muted">PIN switching will be enabled after a secure server-backed PIN flow is implemented.</p>
                  </div>
                  <Badge variant="warning">Unavailable</Badge>
                </div>
              </div>

              <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg">
                <h4 className="font-medium mb-2">Shared-device security</h4>
                <p className="text-sm text-text-muted">Sign out when leaving a shared device. Automatic inactivity locking is not configured.</p>
              </div>
            </div>
          )}

          {activeTab === 'preferences' && (
            <div className="space-y-6">
              <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium">Dark Mode</h3>
                    <p className="text-sm text-text-muted">Better for night shifts and low-light conditions</p>
                  </div>
                  <button
                    onClick={() => setDarkMode(!darkMode)}
                    className={cn('relative w-12 h-7 rounded-full transition-colors', darkMode ? 'bg-primary' : 'bg-gray-300 dark:bg-gray-600')}
                    role="switch"
                    aria-checked={darkMode}
                  >
                    <span className={cn('absolute top-0.5 w-6 h-6 rounded-full bg-white shadow-md transition-transform', darkMode ? 'translate-x-5' : 'translate-x-0.5')} />
                  </button>
                </div>
              </div>

              <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium">Arrival Alerts</h3>
                    <p className="text-sm text-text-muted">Sound notification when visitors arrive at gate</p>
                  </div>
                  <button className="relative w-12 h-7 rounded-full bg-primary transition-colors" role="switch" aria-checked={true}>
                    <span className="absolute top-0.5 left-5.5 w-6 h-6 rounded-full bg-white shadow-md" />
                  </button>
                </div>
              </div>

              <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-medium">Handover Reminders</h3>
                    <p className="text-sm text-text-muted">Notify 30 minutes before shift change</p>
                  </div>
                  <button className="relative w-12 h-7 rounded-full bg-primary transition-colors" role="switch" aria-checked={true}>
                    <span className="absolute top-0.5 left-5.5 w-6 h-6 rounded-full bg-white shadow-md" />
                  </button>
                </div>
              </div>

              <div className="p-4 bg-gray-50 dark:bg-gray-800/50 rounded-lg">
                <h4 className="font-medium mb-3">Language</h4>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="radio" name="language" checked={true} className="w-4 h-4 text-primary border-border focus:ring-primary" />
                    <span>English (Default)</span>
                  </label>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="radio" name="language" className="w-4 h-4 text-primary border-border focus:ring-primary" />
                    <span>Kiswahili</span>
                  </label>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}