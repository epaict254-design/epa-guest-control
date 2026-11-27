import { cn } from '@/utils/helpers';

export interface TabsProps {
  tabs: Array<{ id: string; label: string; icon?: React.ReactNode; count?: number }>;
  activeTab: string;
  onChange: (tabId: string) => void;
  className?: string;
  variant?: 'default' | 'pills' | 'underline';
}

export function Tabs({ tabs, activeTab, onChange, className, variant = 'underline' }: TabsProps) {
  const tabClasses = {
    default: 'tab',
    pills: 'inline-flex min-h-11 max-w-full items-center px-3 py-2 rounded-lg text-left text-sm font-medium transition-colors',
    underline: 'tab',
  };

  const activeTabClasses = {
    default: 'tab-active',
    pills: 'bg-primary text-white',
    underline: 'tab-active',
  };

  return (
    <div className={cn('flex min-w-0 flex-wrap gap-1', variant === 'default' && 'border-b border-border', className)} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={activeTab === tab.id}
          aria-controls={`${tab.id}-panel`}
          id={`${tab.id}-trigger`}
          onClick={() => onChange(tab.id)}
          className={cn(
            tabClasses[variant],
            activeTab === tab.id ? activeTabClasses[variant] : '',
            variant === 'pills' && 'whitespace-normal hover:bg-gray-100 dark:hover:bg-gray-800',
            variant === 'underline' && 'border-b-2'
          )}
        >
          {tab.icon && <span className="mr-2 flex shrink-0 items-center">{tab.icon}</span>}
          <span className="min-w-0">{tab.label}</span>
          {tab.count !== undefined && (
            <span className={cn('ml-2 shrink-0 whitespace-nowrap px-1.5 py-0.5 text-xs rounded-full', activeTab === tab.id ? 'bg-white/20 text-white' : 'bg-gray-100 dark:bg-gray-800 text-text-secondary')}>
              {tab.count}
            </span>
          )}
        </button>
      ))}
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