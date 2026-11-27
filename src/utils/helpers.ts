import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: Date | string | number, options?: Intl.DateTimeFormatOptions): string {
  const d = new Date(date);
  return d.toLocaleDateString('en-KE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    ...options,
  });
}

export function formatTime(date: Date | string | number): string {
  const d = new Date(date);
  return d.toLocaleTimeString('en-KE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatDateTime(date: Date | string | number): string {
  const d = new Date(date);
  return `${formatDate(d)} ${formatTime(d)}`;
}

export function formatRelativeTime(date: Date | string | number): string {
  const d = new Date(date);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return formatDate(d);
}

export function generateId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`;
}

export function generateDeviceId(): string {
  if (typeof window !== 'undefined') {
    let deviceId = localStorage.getItem('device_id');
    if (!deviceId) {
      deviceId = `dev-${generateId()}`;
      localStorage.setItem('device_id', deviceId);
    }
    return deviceId;
  }
  return `dev-${generateId()}`;
}

export const getDeviceId = generateDeviceId;

export function validateKenyanPlate(plate: string): { isValid: boolean; normalized: string; format?: 'old' | 'new' } {
  const cleaned = plate.trim().toUpperCase().replace(/\s+/g, '');
  
  const oldFormat = /^K[A-Z]{2}\s?\d{1,3}[A-Z]?$/;
  const newFormat = /^K[A-Z]{3}\s?\d{3}$/;
  const oldFormatNoSpace = /^K[A-Z]{2}\d{1,3}[A-Z]?$/;
  const newFormatNoSpace = /^K[A-Z]{3}\d{3}$/;

  if (oldFormat.test(cleaned) || oldFormatNoSpace.test(cleaned)) {
    const match = cleaned.match(/^(K[A-Z]{2})(\d{1,3}[A-Z]?)$/);
    if (match) {
      return { isValid: true, normalized: `${match[1]} ${match[2]}`, format: 'old' };
    }
  }

  if (newFormat.test(cleaned) || newFormatNoSpace.test(cleaned)) {
    const match = cleaned.match(/^(K[A-Z]{3})(\d{3})$/);
    if (match) {
      return { isValid: true, normalized: `${match[1]} ${match[2]}`, format: 'new' };
    }
  }

  return { isValid: false, normalized: cleaned };
}

export function validatePhoneNumber(phone: string): { isValid: boolean; normalized: string } {
  const cleaned = phone.replace(/\D/g, '');
  
  if (cleaned.startsWith('254') && cleaned.length === 12) {
    return { isValid: true, normalized: `+${cleaned}` };
  }
  
  if (cleaned.startsWith('0') && cleaned.length === 10) {
    return { isValid: true, normalized: `+254${cleaned.substring(1)}` };
  }
  
  if (cleaned.length === 9 && !cleaned.startsWith('0')) {
    return { isValid: true, normalized: `+254${cleaned}` };
  }

  return { isValid: false, normalized: phone };
}

export function validateNationalId(id: string): boolean {
  const cleaned = id.replace(/\D/g, '');
  return cleaned.length === 8 && /^\d{8}$/.test(cleaned);
}

export function validatePassport(passport: string): boolean {
  return /^[A-Z0-9]{6,9}$/i.test(passport.trim());
}

export function debounce<T extends (...args: unknown[]) => unknown>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timeoutId) clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func(...args), wait);
  };
}

export function throttle<T extends (...args: unknown[]) => unknown>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle = false;
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export function getRoleLabel(role: string): string {
  const labels: Record<string, string> = {
    gate_officer: 'Gate Officer',
    receptionist: 'Receptionist',
    supervisor: 'Supervisor',
    manager: 'Manager',
    ict_admin: 'ICT Admin',
  };
  return labels[role] || role;
}

export function getStatusColor(status: string): string {
  const colors: Record<string, string> = {
    inside: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
    cleared: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
    left: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400',
    cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
    pending: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400',
    authorised: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
    rejected: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
    released: 'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400',
    in_custody: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
    handed_back: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
  };
  return colors[status] || 'bg-gray-100 text-gray-800';
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isToday(date: Date | string | number): boolean {
  const d = new Date(date);
  const today = new Date();
  return d.toDateString() === today.toDateString();
}

export function isOverdue(date: Date | string | number): boolean {
  return new Date(date) < new Date();
}

export function timeUntil(target: Date | string | number): { hours: number; minutes: number; seconds: number; isPast: boolean } {
  const targetTime = new Date(target).getTime();
  const now = new Date().getTime();
  const diff = targetTime - now;
  
  if (diff <= 0) return { hours: 0, minutes: 0, seconds: 0, isPast: true };
  
  const hours = Math.floor(diff / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  
  return { hours, minutes, seconds, isPast: false };
}

export function parseTimeString(timeStr: string): { hours: number; minutes: number } | null {
  const match = timeStr.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  return { hours: parseInt(match[1], 10), minutes: parseInt(match[2], 10) };
}

export function getNextShiftTime(shiftTime: string, _timezone: string = 'Africa/Nairobi'): Date {
  const now = new Date();
  const { hours, minutes } = parseTimeString(shiftTime) || { hours: 15, minutes: 0 };
  
  const shiftDate = new Date(now);
  shiftDate.setHours(hours, minutes, 0, 0);
  
  if (shiftDate <= now) {
    shiftDate.setDate(shiftDate.getDate() + 1);
  }
  
  return shiftDate;
}