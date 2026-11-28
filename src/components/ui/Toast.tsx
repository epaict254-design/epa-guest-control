import { X, CheckCircle, AlertCircle, AlertTriangle, Info } from 'lucide-react';
import { cn } from '@/utils/helpers';
import { create } from 'zustand';

export interface Toast {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  message?: string;
  duration?: number;
}

interface ToasterState {
  toasts: Toast[];
  addToast: (toast: Omit<Toast, 'id'>) => string;
  removeToast: (id: string) => void;
}

const toasterStore = create<ToasterState>((set) => ({
  toasts: [],
  addToast: (toast) => {
    const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const newToast = { ...toast, id };
    set((state) => ({ toasts: [...state.toasts, newToast] }));
    if (toast.duration !== 0) {
      setTimeout(() => {
        set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
      }, toast.duration || 5000);
    }
    return id;
  },
  removeToast: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

export function useToaster() {
  return toasterStore();
}

export function Toaster() {
  const { toasts, removeToast } = useToaster();

  const icons = {
    success: <CheckCircle className="h-4 w-4" />,
    error: <AlertCircle className="h-4 w-4" />,
    warning: <AlertTriangle className="h-4 w-4" />,
    info: <Info className="h-4 w-4" />,
  };

  const accentClasses = {
    success: 'bg-success/10 text-success',
    error: 'bg-danger/10 text-danger',
    warning: 'bg-warning/10 text-warning',
    info: 'bg-primary/10 text-primary',
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-3 z-[60] flex flex-col gap-2 sm:inset-x-auto sm:right-5 sm:w-96"
      style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
      role="region"
      aria-label="Notifications"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="toast pointer-events-auto animate-slide-in"
          role="alert"
          aria-live="polite"
        >
          <span className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full', accentClasses[toast.type])}>
            {icons[toast.type]}
          </span>
          <div className="min-w-0 flex-1 py-0.5">
            <p className="text-sm font-semibold text-text-primary">{toast.title}</p>
            {toast.message && <p className="mt-0.5 text-sm text-pretty text-text-secondary">{toast.message}</p>}
          </div>
          <button type="button" onClick={() => removeToast(toast.id)} className="-mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-surface-hover hover:text-text-primary" aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function toast(title: string, message?: string, type: Toast['type'] = 'info', duration = 5000) {
  toasterStore.getState().addToast({ title, message, type, duration });
}

toast.success = (title: string, message?: string, duration?: number) => toast(title, message, 'success', duration);
toast.error = (title: string, message?: string, duration?: number) => toast(title, message, 'error', duration);
toast.warning = (title: string, message?: string, duration?: number) => toast(title, message, 'warning', duration);
toast.info = (title: string, message?: string, duration?: number) => toast(title, message, 'info', duration);
