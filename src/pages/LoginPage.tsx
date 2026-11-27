import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuthStore } from '@/services/auth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardHeader, CardContent, CardFooter } from '@/components/ui/Card';
import { toast } from '@/components/ui/Toast';
import { Eye, EyeOff, Loader2 } from 'lucide-react';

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
    <div className="min-h-screen min-h-[100dvh] bg-background flex items-center justify-center p-4">
      <Card className="w-full max-w-md" elevated>
        <CardHeader className="text-center pb-2">
          <div className="mx-auto mb-4 w-16 h-16 rounded-xl bg-white border border-border p-1 flex items-center justify-center">
            <img src="/epashikino-logo.png" alt="Epashikino Resort & Spa logo" className="w-full h-full object-contain" />
          </div>
          <h1 className="text-2xl font-bold text-text-primary">Epashikino Resort & Spa</h1>
          <p className="text-text-secondary mt-1">Gate & Reception Control</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <Input
              {...register('email')}
              type="email"
              label="Email"
              placeholder="gate@epashikino.com"
              error={errors.email?.message}
              autoComplete="email"
              disabled={isLoading}
            />
            <div className="relative">
              <Input
                {...register('password')}
                type={showPassword ? 'text' : 'password'}
                label="Password"
                placeholder="••••••••"
                error={errors.password?.message}
                autoComplete="current-password"
                disabled={isLoading}
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="text-text-muted hover:text-text-primary"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                }
              />
            </div>

            <Button type="submit" className="w-full" size="lg" loading={isLoading} leftIcon={<Loader2 className="w-4 h-4" />}>
              Sign In
            </Button>
          </form>

          {authError && <p role="alert" className="mt-4 text-sm text-danger">{authError}</p>}
        </CardContent>
        <CardFooter className="justify-center pt-0">
          <p className="text-xs text-text-muted">
            Epashikino Resort & Spa, Nakuru, Kenya
          </p>
        </CardFooter>
      </Card>
    </div>
  );
}