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
    success: <CheckCircle className="w-5 h-5 text-success" />,
    error: <AlertCircle className="w-5 h-5 text-danger" />,
    warning: <AlertTriangle className="w-5 h-5 text-warning" />,
    info: <Info className="w-5 h-5 text-primary" />,
  };

  const bgClasses = {
    success: 'bg-success',
    error: 'bg-danger',
    warning: 'bg-warning',
    info: 'bg-primary',
  };

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none" role="region" aria-label="Notifications">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn('toast pointer-events-auto animate-slide-in', bgClasses[toast.type])}
          role="alert"
          aria-live="polite"
        >
          {icons[toast.type]}
          <div className="flex-1 min-w-0">
            <p className="font-medium text-white">{toast.title}</p>
            {toast.message && <p className="text-sm text-white/90">{toast.message}</p>}
          </div>
          <button onClick={() => removeToast(toast.id)} className="p-1 text-white/70 hover:text-white transition-colors" aria-label="Dismiss">
            <X className="w-4 h-4" />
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