import { cn } from '@/utils/helpers';

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
  onClick?: () => void;
}

export function Card({ children, className, elevated, onClick }: CardProps) {
  return (
    <div
      className={cn(elevated ? 'card-elevated' : 'card', onClick && 'cursor-pointer hover:-translate-y-0.5 hover:shadow-md transition-all', className)}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); }} : undefined}
    >
      {children}
    </div>
  );
}

export interface CardHeaderProps {
  children: React.ReactNode;
  className?: string;
  action?: React.ReactNode;
}

export function CardHeader({ children, className, action }: CardHeaderProps) {
  return (
    <div className={cn('min-w-0 px-3.5 py-2.5 sm:px-4 border-b border-border bg-surface-muted/60 flex flex-wrap items-start sm:items-center justify-between gap-2.5', className)}>
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export interface CardContentProps {
  children: React.ReactNode;
  className?: string;
}

export function CardContent({ children, className }: CardContentProps) {
  return <div className={cn('min-w-0 px-3.5 py-3 sm:px-4 sm:py-3.5', className)}>{children}</div>;
}

export interface CardFooterProps {
  children: React.ReactNode;
  className?: string;
}

export function CardFooter({ children, className }: CardFooterProps) {
  return <div className={cn('min-w-0 px-3.5 py-2.5 sm:px-4 border-t border-border flex flex-wrap items-center justify-end gap-2.5', className)}>{children}</div>;
}
