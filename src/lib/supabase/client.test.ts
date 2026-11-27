import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('getSupabaseClient', () => {
  it('reports missing configuration instead of constructing an invalid client', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    const { getSupabaseClient } = await import('./client');

    expect(() => getSupabaseClient()).toThrow(/Supabase is not configured/);
  });

  it('creates and reuses the configured client', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test-anon-key');
    const { getSupabaseClient } = await import('./client');

    expect(getSupabaseClient()).toBe(getSupabaseClient());
  });
});
