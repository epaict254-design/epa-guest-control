import { cn } from '@/utils/helpers';

export interface BadgeProps {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'gray';
  className?: string;
  dot?: boolean;
  icon?: React.ReactNode;
}

export function Badge({ children, variant = 'gray', className, dot, icon }: BadgeProps) {
  const variantClasses = {
    primary: 'badge-primary',
    secondary: 'badge-secondary',
    success: 'badge-success',
    warning: 'badge-warning',
    danger: 'badge-danger',
    gray: 'badge-gray',
  };

  return (
    <span className={cn('badge', variantClasses[variant], className)}>
      {dot && <span className={cn('w-1.5 h-1.5 shrink-0 rounded-full', variant === 'success' && 'bg-success', variant === 'warning' && 'bg-warning', variant === 'danger' && 'bg-danger', variant === 'primary' && 'bg-primary', variant === 'secondary' && 'bg-secondary', variant === 'gray' && 'bg-text-muted')} />}
      {icon}
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const statusConfig: Record<string, { label: string; variant: BadgeProps['variant']; dot: boolean }> = {
    inside: { label: 'Inside', variant: 'primary', dot: true },
    cleared: { label: 'Cleared', variant: 'success', dot: true },
    left: { label: 'Left', variant: 'gray', dot: false },
    cancelled: { label: 'Cancelled', variant: 'danger', dot: false },
    pending: { label: 'Pending', variant: 'warning', dot: true },
    authorised: { label: 'Authorised', variant: 'success', dot: true },
    rejected: { label: 'Rejected', variant: 'danger', dot: false },
    released: { label: 'Released', variant: 'gray', dot: false },
    in_custody: { label: 'In Custody', variant: 'primary', dot: true },
    handed_back: { label: 'Returned', variant: 'success', dot: false },
  };

  const config = statusConfig[status] || { label: status, variant: 'gray', dot: false };
  return <Badge variant={config.variant} dot={config.dot}>{config.label}</Badge>;
}
