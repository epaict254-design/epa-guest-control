import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuthStore } from '@/services/auth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { toast } from '@/components/ui/Toast';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail, MapPin } from 'lucide-react';

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuthStore();
  const authError = useAuthStore((state) => state.authError);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const { register, handleSubmit, formState: { errors } } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: LoginForm) => {
    setIsLoading(true);
    try {
      await login(data.email, data.password);
      toast.success('Welcome back!', `Signed in as ${data.email}`);
    } catch (error: unknown) {
      toast.error('Sign in failed', error instanceof Error ? error.message : 'Invalid credentials');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen min-h-[100dvh] flex-col items-center justify-center overflow-hidden bg-primary-dark px-4 py-8">
      <img
        src="/images/epashikino-grounds.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-primary-dark/55 backdrop-blur-[2px]" aria-hidden="true" />

      <main className="relative w-full max-w-[380px] animate-scale-in">
        <div className="rounded-2xl border border-white/20 bg-surface/95 p-6 shadow-2xl backdrop-blur-md sm:p-7">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-white p-1.5 shadow-sm">
              <img src="/epashikino-logo.png" alt="Epashikino Resort & Spa logo" className="h-full w-full object-contain" />
            </div>
            <h1 className="mt-4 text-xl text-text-primary sm:text-2xl">Welcome back</h1>
            <p className="mt-1 text-sm text-text-secondary">
              Sign in to Gate &amp; Reception Control
            </p>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <Input
              {...register('email')}
              type="email"
              label="Email"
              placeholder="gate@epashikino.com"
              error={errors.email?.message}
              autoComplete="email"
              disabled={isLoading}
              leftIcon={<Mail className="h-4 w-4" />}
            />
            <Input
              {...register('password')}
              type={showPassword ? 'text' : 'password'}
              label="Password"
              placeholder="••••••••"
              error={errors.password?.message}
              autoComplete="current-password"
              disabled={isLoading}
              leftIcon={<Lock className="h-4 w-4" />}
              rightIcon={
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-text-muted hover:bg-surface-hover hover:text-text-primary"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />

            <Button type="submit" className="w-full" loading={isLoading} rightIcon={<ArrowRight className="h-4 w-4" />}>
              Sign In
            </Button>
          </form>

          {authError && (
            <p role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{authError}</span>
            </p>
          )}
        </div>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-white/85">
          <MapPin className="h-3.5 w-3.5" />
          Epashikino Resort &amp; Spa, Nakuru, Kenya
        </p>
      </main>
    </div>
  );
}
