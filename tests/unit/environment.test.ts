import { describe, expect, it } from 'vitest';
import { publicEnvironment } from '@receipts/validation';

describe('public environment configuration', () => {
  const key = 'sb_publishable_synthetic';
  it('allows startup with empty configuration', () => {
    expect(
      publicEnvironment.safeParse({
        VITE_SUPABASE_URL: '',
        VITE_SUPABASE_PUBLISHABLE_KEY: '',
      }).success,
    ).toBe(true);
  });
  it('accepts public hosted and local configuration', () => {
    for (const url of ['https://example.invalid', 'http://127.0.0.1:54321']) {
      expect(
        publicEnvironment.safeParse({
          VITE_SUPABASE_URL: url,
          VITE_SUPABASE_PUBLISHABLE_KEY: key,
        }).success,
      ).toBe(true);
    }
  });
  it('rejects partial, malformed, and privileged configuration', () => {
    for (const config of [
      { VITE_SUPABASE_PUBLISHABLE_KEY: key },
      {
        VITE_SUPABASE_URL: 'http://example.invalid',
        VITE_SUPABASE_PUBLISHABLE_KEY: key,
      },
      { VITE_SUPABASE_URL: 'invalid-url', VITE_SUPABASE_PUBLISHABLE_KEY: key },
      {
        VITE_SUPABASE_URL: 'https://example.invalid',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_synthetic',
      },
    ]) {
      expect(publicEnvironment.safeParse(config).success).toBe(false);
    }
  });
});
