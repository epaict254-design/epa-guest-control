import { describe, expect, it } from 'vitest';
import { getRoleHomePath } from './routes';

describe('getRoleHomePath', () => {
  it.each([
    ['gate_officer', '/gate'],
    ['receptionist', '/reception'],
    ['supervisor', '/supervisor'],
    ['manager', '/manager'],
    ['ict_admin', '/admin'],
  ] as const)('routes %s to its workspace', (role, path) => {
    expect(getRoleHomePath(role)).toBe(path);
  });
});
