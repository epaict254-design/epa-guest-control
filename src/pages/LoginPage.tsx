import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuthStore } from '@/services/auth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { toast } from '@/components/ui/Toast';
import { AlertCircle, ArrowRight, ClipboardCheck, DoorOpen, Eye, EyeOff, Lock, Mail, MapPin, ShieldCheck } from 'lucide-react';

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginForm = z.infer<typeof loginSchema>;

const highlights = [
  { icon: DoorOpen, label: 'Gate arrivals and release checklists' },
  { icon: ClipboardCheck, label: 'Reception clearance and staff item approvals' },
  { icon: ShieldCheck, label: 'Blacklist checks and a complete audit trail' },
];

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
    <div className="grid min-h-screen min-h-[100dvh] bg-surface lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden overflow-hidden bg-primary-dark lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16" aria-hidden="true">
        <img
          src="/images/resort-entrance.png"
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-primary-dark via-primary-dark/60 to-primary-dark/20" />

        <div className="relative flex items-center gap-3 text-white">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white p-1 shadow-sm">
            <img src="/epashikino-logo.png" alt="" className="h-full w-full object-contain" />
          </div>
          <div className="leading-tight">
            <p className="font-display font-semibold">Epashikino</p>
            <p className="text-xs tracking-wider text-secondary-light uppercase">Resort &amp; Spa</p>
          </div>
        </div>

        <div className="relative max-w-lg text-white">
          <p className="page-eyebrow text-secondary-light">Gate &amp; Reception Control</p>
          <h2 className="mt-4 font-display text-4xl leading-tight font-bold text-balance text-white xl:text-5xl">
            Every arrival, accounted for.
          </h2>
          <ul className="mt-8 space-y-3">
            {highlights.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-3 text-sm text-white/85">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-secondary-light ring-1 ring-white/15 backdrop-blur">
                  <Icon className="h-4 w-4" />
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <main className="flex flex-col px-5 py-8 sm:px-10">
        <div className="flex items-center gap-3 lg:hidden">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-white p-1">
            <img src="/epashikino-logo.png" alt="" className="h-full w-full object-contain" />
          </div>
          <div className="leading-tight">
            <p className="font-display font-semibold text-text-primary">Epashikino</p>
            <p className="text-xs tracking-wider text-secondary-dark uppercase">Resort &amp; Spa</p>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <p className="page-eyebrow">Staff sign in</p>
          <h1 className="mt-2 text-3xl text-text-primary">Welcome back</h1>
          <p className="mt-2 text-text-secondary">
            Sign in to Epashikino Resort &amp; Spa Gate &amp; Reception Control.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="mt-8 space-y-5" noValidate>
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

            <Button type="submit" className="w-full" size="lg" loading={isLoading} rightIcon={<ArrowRight className="h-4 w-4" />}>
              Sign In
            </Button>
          </form>

          {authError && (
            <p role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-danger/20 bg-danger/5 p-3 text-sm text-danger">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{authError}</span>
            </p>
          )}
        </div>

        <p className="flex items-center justify-center gap-1.5 text-xs text-text-muted">
          <MapPin className="h-3.5 w-3.5" />
          Epashikino Resort &amp; Spa, Nakuru, Kenya
        </p>
      </main>
    </div>
  );
}
