import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import { getSupabaseClient } from '@/lib/supabase/client';
import type { UserProfile, UserRole } from '@/types';

type ProfileRow = {
  id: string;
  full_name: string;
  role: UserRole;
  department: string | null;
  phone: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
};

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  authError: string | null;
  setUser: (user: User | null) => void;
  setProfile: (profile: UserProfile | null) => void;
  setLoading: (loading: boolean) => void;
  setAuthError: (message: string | null) => void;
  login: (email: string, password: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
  switchUser: (pin: string) => Promise<UserProfile>;
  updateUserProfile: (uid: string, data: Partial<UserProfile>) => Promise<void>;
  hasRole: (roles: UserRole[]) => boolean;
}

function toUserProfile(row: ProfileRow, email: string): UserProfile {
  return {
    uid: row.id,
    email,
    displayName: row.full_name,
    role: row.role,
    departmentId: row.department ?? undefined,
    phoneNumber: row.phone ?? undefined,
    isActive: row.active,
    createdAt: new Date(row.created_at),
    updatedAt: new Date(row.updated_at),
  };
}

async function loadProfile(user: User): Promise<UserProfile> {
  const { data, error } = await getSupabaseClient().rpc('get_my_profile');
  if (error) throw error;

  const row = (Array.isArray(data) ? data[0] : data) as ProfileRow | undefined;
  if (!row || row.id !== user.id || !row.active) {
    throw new Error('Your Supabase account has no active staff profile. Contact an administrator.');
  }
  return toUserProfile(row, user.email ?? '');
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  isLoading: true,
  isAuthenticated: false,
  authError: null,

  setUser: (user) => set({ user, isAuthenticated: !!user }),
  setProfile: (profile) => set({ profile }),
  setLoading: (isLoading) => set({ isLoading }),
  setAuthError: (authError) => set({ authError }),

  login: async (email, password) => {
    const client = getSupabaseClient();
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error('Supabase did not return a signed-in user.');

    try {
      const profile = await loadProfile(data.user);
      set({ user: data.user, profile, isAuthenticated: true, isLoading: false, authError: null });
      return profile;
    } catch (error) {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) throw signOutError;
      throw error;
    }
  },

  logout: async () => {
    const { error } = await getSupabaseClient().auth.signOut();
    if (error) throw error;
    set({ user: null, profile: null, isAuthenticated: false, authError: null });
  },

  switchUser: async () => {
    throw new Error('PIN user switching is not enabled. Sign out before another staff member signs in.');
  },

  updateUserProfile: async (uid, data) => {
    if (uid !== get().user?.id) throw new Error('You can only update your own profile.');
    const { error } = await getSupabaseClient().rpc('update_my_profile', {
      p_full_name: data.displayName,
      p_phone: data.phoneNumber || null,
    });
    if (error) throw error;

    const profile = get().profile;
    if (profile) {
      set({
        profile: {
          ...profile,
          displayName: data.displayName ?? profile.displayName,
          phoneNumber: data.phoneNumber || undefined,
        },
      });
    }
  },

  hasRole: (roles) => {
    const { profile } = get();
    return profile ? roles.includes(profile.role) : false;
  },
}));

let authListener: { unsubscribe: () => void } | undefined;

export async function initAuth(): Promise<void> {
  if (authListener) return;

  const client = getSupabaseClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;

  if (data.session?.user) {
    try {
      const profile = await loadProfile(data.session.user);
      useAuthStore.setState({
        user: data.session.user,
        profile,
        isAuthenticated: true,
        authError: null,
      });
    } catch (profileError) {
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) throw signOutError;
      useAuthStore.setState({
        user: null,
        profile: null,
        isAuthenticated: false,
        authError: profileError instanceof Error ? profileError.message : 'Staff profile could not be loaded.',
      });
    }
  }

  authListener = client.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' || !session?.user) {
      useAuthStore.setState({
        user: null,
        profile: null,
        isAuthenticated: false,
      });
      return;
    }

    if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
      window.setTimeout(() => {
        void loadProfile(session.user).then(
          (profile) => useAuthStore.setState({
            user: session.user,
            profile,
            isAuthenticated: true,
            authError: null,
          }),
          (profileError: unknown) => useAuthStore.setState({
            user: session.user,
            profile: null,
            isAuthenticated: true,
            authError: profileError instanceof Error ? profileError.message : 'Staff profile could not be loaded.',
          }),
        );
      }, 0);
    }
  }).data.subscription;

  useAuthStore.setState({ isLoading: false, authError: null });
}

export function getCurrentUser(): User | null {
  return useAuthStore.getState().user;
}

export function getCurrentProfile(): UserProfile | null {
  return useAuthStore.getState().profile;
}

export function requireRole(roles: UserRole[]): boolean {
  const profile = getCurrentProfile();
  return profile ? roles.includes(profile.role) : false;
}

export function canAccessGate(): boolean {
  return requireRole(['gate_officer', 'manager', 'ict_admin']);
}

export function canAccessReception(): boolean {
  return requireRole(['receptionist', 'manager', 'ict_admin']);
}

export function canAccessSupervisor(): boolean {
  return requireRole(['supervisor', 'manager', 'ict_admin']);
}

export function canAccessManager(): boolean {
  return requireRole(['manager', 'ict_admin']);
}

export function canAccessAdmin(): boolean {
  return requireRole(['ict_admin']);
}

export function canAuthoriseStaffItems(): boolean {
  return requireRole(['supervisor', 'manager', 'ict_admin']);
}

export function canManageUsers(): boolean {
  return requireRole(['ict_admin']);
}

export function canViewAuditLogs(): boolean {
  return requireRole(['manager', 'ict_admin']);
}

export function canOverride(): boolean {
  return requireRole(['manager', 'ict_admin']);
}
