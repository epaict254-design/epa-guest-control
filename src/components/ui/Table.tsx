import { forwardRef, type TableHTMLAttributes, type ThHTMLAttributes, type TdHTMLAttributes } from 'react';
import { cn } from '@/utils/helpers';

export interface TableProps extends TableHTMLAttributes<HTMLTableElement> {
  striped?: boolean;
  hoverable?: boolean;
  compact?: boolean;
}

export const Table = forwardRef<HTMLTableElement, TableProps>(
  ({ className, striped, hoverable = true, compact, children, ...props }, ref) => (
    <div className="table-container">
      <table
        ref={ref}
        className={cn('table', striped && 'bg-white dark:bg-gray-900', compact && 'text-xs', className)}
        {...props}
      >
        {children}
      </table>
    </div>
  )
);

Table.displayName = 'Table';

export interface TheadProps {
  children: React.ReactNode;
  className?: string;
}

export function Thead({ children, className }: TheadProps) {
  return <thead className={cn(className)}>{children}</thead>;
}

export interface TbodyProps {
  children: React.ReactNode;
  className?: string;
}

export function Tbody({ children, className }: TbodyProps) {
  return <tbody className={cn(className)}>{children}</tbody>;
}

export interface TrProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  hoverable?: boolean;
}

export const Tr = forwardRef<HTMLTableRowElement, TrProps>(
  ({ className, children, onClick, hoverable = true, ...props }, ref) => (
    <tr
      ref={ref}
      className={cn(hoverable && 'hover:bg-gray-50 dark:hover:bg-gray-800/50', onClick && 'cursor-pointer', className)}
      onClick={onClick}
      {...props}
    >
      {children}
    </tr>
  )
);

Tr.displayName = 'Tr';

export interface ThProps extends ThHTMLAttributes<HTMLTableCellElement> {
  width?: string;
}

export const Th = forwardRef<HTMLTableCellElement, ThProps>(
  ({ className, width, children, ...props }, ref) => (
    <th ref={ref} className={cn('px-4 py-3 text-left font-semibold text-text-secondary bg-gray-50 dark:bg-gray-800 border-b border-border', className)} style={{ width }} {...props}>
      {children}
    </th>
  )
);

Th.displayName = 'Th';

export interface TdProps extends TdHTMLAttributes<HTMLTableCellElement> {}

export const Td = forwardRef<HTMLTableCellElement, TdProps>(
  ({ className, children, ...props }, ref) => (
    <td ref={ref} className={cn('px-4 py-3 border-b border-border', className)} {...props}>
      {children}
    </td>
  )
);

Td.displayName = 'Td';

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T, index: number) => React.ReactNode;
  width?: string;
  className?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T) => string;
  onRowClick?: (row: T) => void;
  striped?: boolean;
  compact?: boolean;
  emptyMessage?: string;
  loading?: boolean;
  loadingRows?: number;
}

export function DataTable<T>({ columns, data, keyExtractor, onRowClick, striped, compact, emptyMessage = 'No data available', loading, loadingRows = 5 }: DataTableProps<T>) {
  if (loading) {
    return (
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              {columns.map((col) => <Th key={col.key} width={col.width}>{col.header}</Th>)}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: loadingRows }).map((_, i) => (
              <tr key={i}>
                {columns.map((col) => (
                  <Td key={col.key}><div className="skeleton h-4 w-full" /></Td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="table-container">
        <table className="table">
          <thead>
            <tr>
              {columns.map((col) => <Th key={col.key} width={col.width}>{col.header}</Th>)}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-text-muted">{emptyMessage}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="table-container">
      <table className={cn('table', striped && 'bg-white dark:bg-gray-900', compact && 'text-xs')}>
        <thead>
          <tr>
            {columns.map((col) => <Th key={col.key} width={col.width}>{col.header}</Th>)}
          </tr>
        </thead>
        <tbody>
{data.map((row, rowIndex) => (
              <Tr key={keyExtractor(row)} onClick={() => onRowClick?.(row)} hoverable={true} className={cn(onRowClick && 'cursor-pointer')}>
              {columns.map((col) => (
                <Td key={col.key} className={col.className}>
                  {col.render ? col.render(row, rowIndex) : String((row as Record<string, unknown>)[col.key] ?? '')}
                </Td>
              ))}
            </Tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}