import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Save, User } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { toast } from '@/components/ui/Toast';
import { useAuthStore } from '@/services/auth';
import { cn } from '@/utils/helpers';

const profileSchema = z.object({
  displayName: z.string().min(2, 'Name too short'),
  phoneNumber: z.string().optional(),
  email: z.string().email('Invalid email'),
});

type ProfileForm = z.infer<typeof profileSchema>;

export function ProfilePage() {
  const { profile, updateUserProfile } = useAuthStore();
  const [activeTab, setActiveTab] = useState<'profile' | 'security'>('profile');
  const [isLoading, setIsLoading] = useState(false);

  const {
    register: registerProfile,
    handleSubmit: handleSubmitProfile,
    formState: { errors: profileErrors },
  } = useForm<ProfileForm>({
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
      await updateUserProfile(profile!.uid, {
        displayName: data.displayName,
        phoneNumber: data.phoneNumber,
      });
      toast.success('Profile updated', 'Your profile has been saved');
    } catch (error: unknown) {
      toast.error('Update failed', error instanceof Error ? error.message : 'Could not update profile');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-text-primary sm:text-2xl">Profile &amp; Settings</h1>
          <p className="text-sm text-text-secondary">Manage your staff profile and session security</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10">
              <User className="h-5 w-5 text-primary" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold">{profile?.displayName}</h2>
              <p className="text-xs text-text-muted capitalize">
                {profile?.role.replace('_', ' ')}
                {profile?.departmentId ? ` · ${profile.departmentId}` : ''}
              </p>
              <p className="truncate text-xs text-text-muted">{profile?.email}</p>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="mb-4 flex gap-1 border-b border-border" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'profile'}
              onClick={() => setActiveTab('profile')}
              className={cn(
                '-mb-px border-b-2 px-3 py-2 text-[13px] font-medium transition-colors',
                activeTab === 'profile'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-text-muted hover:text-text-primary',
              )}
            >
              Profile
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'security'}
              onClick={() => setActiveTab('security')}
              className={cn(
                '-mb-px border-b-2 px-3 py-2 text-[13px] font-medium transition-colors',
                activeTab === 'security'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-text-muted hover:text-text-primary',
              )}
            >
              Security
            </button>
          </div>

          {activeTab === 'profile' && (
            <form onSubmit={handleSubmitProfile(onSubmitProfile)} className="space-y-3">
              <Input {...registerProfile('displayName')} label="Full Name" error={profileErrors.displayName?.message} />
              <Input {...registerProfile('email')} label="Email" type="email" disabled />
              <Input
                {...registerProfile('phoneNumber')}
                label="Phone Number"
                placeholder="+2547XXXXXXXX"
                error={profileErrors.phoneNumber?.message}
              />
              <CardFooter className="-mx-3.5 -mb-3 mt-4 sm:-mx-4 sm:-mb-3.5">
                <Button type="submit" loading={isLoading} leftIcon={<Save className="h-4 w-4" />}>
                  Save Changes
                </Button>
              </CardFooter>
            </form>
          )}

          {activeTab === 'security' && (
            <div className="space-y-3">
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium">Shared-Device Shift Attribution</h3>
                    <p className="text-xs text-text-muted">
                      Active Gate shift officers, Receptionists, and Supervisor HOD selections persist per account and reset on Shift Handover.
                    </p>
                  </div>
                  <Badge variant="success" dot>Active</Badge>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-surface-muted p-3.5">
                <h4 className="mb-1 text-sm font-medium">Sign-out Policy</h4>
                <p className="text-xs text-text-muted">
                  Always sign out or complete your Shift Handover before handing over a shared tablet or workstation.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
