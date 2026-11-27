import type { UserRole } from '@/types';

const roleHomePaths: Record<UserRole, string> = {
  gate_officer: '/gate',
  receptionist: '/reception',
  supervisor: '/supervisor',
  manager: '/manager',
  ict_admin: '/admin',
};

export function getRoleHomePath(role: UserRole): string {
  return roleHomePaths[role];
}
