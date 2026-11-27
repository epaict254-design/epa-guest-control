import { lazy } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { useAuthStore } from '@/services/auth';
import { Layout } from '@/components/Layout';
import { LoginPage } from '@/pages/LoginPage';
import { Toaster, toast } from '@/components/ui/Toast';
import { Button } from '@/components/ui/Button';
import { getRoleHomePath } from '@/utils/routes';

// Lazy load pages for code splitting
const GatePage = lazy(() => import('@/pages/GatePage').then((m) => ({ default: m.GatePage })));
const ReceptionPage = lazy(() => import('@/pages/ReceptionPage').then((m) => ({ default: m.ReceptionPage })));
const SupervisorPage = lazy(() => import('@/pages/SupervisorPage').then((m) => ({ default: m.SupervisorPage })));
const ManagerPage = lazy(() => import('@/pages/ManagerPage').then((m) => ({ default: m.ManagerPage })));
const AdminPage = lazy(() => import('@/pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const ShiftHandoverPage = lazy(() => import('@/pages/ShiftHandoverPage').then((m) => ({ default: m.ShiftHandoverPage })));
const ProfilePage = lazy(() => import('@/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));

function ProtectedRoute({ children, allowedRoles }: { children: React.ReactNode; allowedRoles: string[] }) {
  const { isAuthenticated, isLoading, profile } = useAuthStore();
  
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary border-t-transparent" />
      </div>
    );
  }
  
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  
  if (!profile || !allowedRoles.includes(profile.role)) {
    return <Navigate to="/unauthorized" replace />;
  }
  
  return <>{children}</>;
}

function UnauthorizedPage() {
  const navigate = useNavigate();
  const { profile, logout } = useAuthStore();

  const signOut = async () => {
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (error) {
      toast.error('Sign out failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <section className="card w-full max-w-md p-8 text-center">
        <h1 className="text-2xl font-bold text-danger mb-2">Access not available</h1>
        <p className="text-text-secondary">
          {profile
            ? `Your current role (${profile.role.replace('_', ' ')}) does not have permission to access this department.`
            : 'Your staff profile could not be verified. Please sign in again or contact an administrator.'}
        </p>
        <div className="mt-6 flex justify-center gap-3">
          {profile && (
            <Button variant="outline" onClick={() => navigate(getRoleHomePath(profile.role), { replace: true })}>
              Go to my workspace
            </Button>
          )}
          <Button variant="ghost" onClick={() => void signOut()}>
            Switch account
          </Button>
        </div>
      </section>
    </main>
  );
}

function AppRoutes() {
  const { isAuthenticated, profile } = useAuthStore();
  const roleHome = profile ? getRoleHomePath(profile.role) : '/unauthorized';
  
  return (
    <Routes>
      <Route path="/login" element={isAuthenticated ? <Navigate to={roleHome} replace /> : <LoginPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      
      <Route element={<Layout />}>
        <Route index element={<Navigate to={isAuthenticated ? roleHome : '/login'} replace />} />
        
        <Route
          path="gate"
          element={
            <ProtectedRoute allowedRoles={['gate_officer', 'manager', 'ict_admin']}>
              <GatePage />
            </ProtectedRoute>
          }
        />
        
        <Route
          path="reception"
          element={
            <ProtectedRoute allowedRoles={['receptionist', 'manager', 'ict_admin']}>
              <ReceptionPage />
            </ProtectedRoute>
          }
        />
        
        <Route
          path="supervisor"
          element={
            <ProtectedRoute allowedRoles={['supervisor', 'manager', 'ict_admin']}>
              <SupervisorPage />
            </ProtectedRoute>
          }
        />
        
        <Route
          path="manager"
          element={
            <ProtectedRoute allowedRoles={['manager', 'ict_admin']}>
              <ManagerPage />
            </ProtectedRoute>
          }
        />
        
        <Route
          path="admin"
          element={
            <ProtectedRoute allowedRoles={['ict_admin']}>
              <AdminPage />
            </ProtectedRoute>
          }
        />
        
        <Route
          path="handover"
          element={
            <ProtectedRoute allowedRoles={['gate_officer', 'receptionist', 'manager', 'ict_admin']}>
              <ShiftHandoverPage />
            </ProtectedRoute>
          }
        />
        
        <Route
          path="profile"
          element={
            <ProtectedRoute allowedRoles={['gate_officer', 'receptionist', 'supervisor', 'manager', 'ict_admin']}>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
      </Route>
      
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  const { isLoading } = useAuthStore();
  
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-primary border-t-transparent" />
      </div>
    );
  }
  
  return (
    <>
      <AppRoutes />
      <Toaster />
    </>
  );
}

export default App;