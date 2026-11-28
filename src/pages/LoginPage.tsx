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
    <div className="flex min-h-screen min-h-[100dvh] flex-col items-center justify-center bg-background px-4 py-8">
      <main className="w-full max-w-[880px] animate-scale-in">
        <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-border bg-surface shadow-xl md:min-h-[460px] md:grid-cols-2">
          {/* Left: Login Form */}
          <div className="flex flex-col justify-center p-7 sm:p-10">
            <div className="flex flex-col items-center text-center md:items-start md:text-left">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-white p-1.5 shadow-xs">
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

            <p className="mt-5 flex items-center justify-center gap-1.5 text-xs text-text-muted md:hidden">
              <MapPin className="h-3.5 w-3.5" />
              Epashikino Resort &amp; Spa, Nakuru, Kenya
            </p>
          </div>

          {/* Right: Faded Resort Image with Crisp Pop-Out Text */}
          <div className="relative hidden overflow-hidden bg-primary-dark md:flex md:flex-col md:justify-between md:p-8">
            <img
              src="/images/epashikino-evening.jpg"
              alt="Epashikino Resort & Spa at dusk"
              className="absolute inset-0 h-full w-full object-cover opacity-65"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-primary-dark/90 via-primary-dark/55 to-primary-dark/40"
              aria-hidden="true"
            />

            <div className="relative z-10">
              <span className="inline-flex items-center rounded-full border border-secondary/40 bg-primary-dark/70 px-3 py-1 text-[11px] font-semibold tracking-wider text-secondary-light uppercase backdrop-blur-sm">
                Epashikino Resort &amp; Spa
              </span>
            </div>

            <div className="relative z-10 space-y-2">
              <h2 className="text-xl font-bold leading-snug text-white drop-shadow-md">
                Gate &amp; Reception Control
              </h2>
              <p className="text-xs leading-relaxed text-white/90 drop-shadow-sm">
                Streamlined visitor check-in, security clearance, and shift handover management.
              </p>
              <div className="flex items-center gap-1.5 pt-2 text-xs font-medium text-secondary-light drop-shadow-sm">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span>Nakuru, Kenya</span>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
