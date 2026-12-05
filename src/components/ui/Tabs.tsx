import { cn } from '@/utils/helpers';

export interface TabsProps {
  tabs: Array<{ id: string; label: string; icon?: React.ReactNode; count?: number }>;
  activeTab: string;
  onChange: (tabId: string) => void;
  className?: string;
  variant?: 'default' | 'pills' | 'underline';
}

export function Tabs({ tabs, activeTab, onChange, className, variant = 'underline' }: TabsProps) {
  const isPills = variant === 'pills';

  return (
    <div className="-mx-1 min-w-0 overflow-x-auto px-1 scrollbar-none">
      <div
        className={cn(
          'flex w-max min-w-full gap-1',
          isPills ? 'rounded-xl border border-border bg-surface p-1 shadow-xs sm:w-fit sm:min-w-0' : 'border-b border-border',
          className,
          'flex-nowrap'
        )}
        role="tablist"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-controls={`${tab.id}-panel`}
              id={`${tab.id}-trigger`}
              onClick={() => onChange(tab.id)}
              className={cn(
                'inline-flex min-h-8.5 shrink-0 items-center gap-1.5 whitespace-nowrap text-[13px] font-medium transition-all duration-150',
                isPills
                  ? cn(
                      'rounded-lg px-3 py-1.5',
                      isActive
                        ? 'bg-primary text-white shadow-xs'
                        : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'
                    )
                  : cn(
                      '-mb-px border-b-2 px-2.5 py-2',
                      isActive
                        ? 'border-primary text-primary'
                        : 'border-transparent text-text-secondary hover:border-border-strong hover:text-text-primary'
                    )
              )}
            >
              {tab.icon && <span className="flex shrink-0 items-center" aria-hidden="true">{tab.icon}</span>}
              <span>{tab.label}</span>
              {tab.count !== undefined && (
                <span
                  className={cn(
                    'min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] leading-none font-semibold tabular-nums',
                    isActive && isPills
                      ? 'bg-white/20 text-white'
                      : isActive
                        ? 'bg-primary/10 text-primary'
                        : 'bg-surface-hover text-text-secondary'
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface TabPanelProps {
  id: string;
  activeTab: string;
  children: React.ReactNode;
  className?: string;
}

export function TabPanel({ id, activeTab, children, className }: TabPanelProps) {
  if (activeTab !== id) return null;
  return <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-trigger`} className={cn('animate-fade-in', className)}>{children}</div>;
}
