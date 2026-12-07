import { z } from 'zod';

const optional = (schema: z.ZodString) =>
  z.preprocess(
    (value) => (value === '' ? undefined : value),
    schema.optional(),
  );

export const publicEnvironment = z
  .object({
    VITE_SUPABASE_URL: optional(
      z
        .string()
        .url()
        .refine((value) => {
          if (!URL.canParse(value)) return false;
          const url = new URL(value);
          return (
            url.protocol === 'https:' ||
            (url.protocol === 'http:' &&
              ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
          );
        }, 'Use HTTPS or local HTTP'),
    ),
    VITE_SUPABASE_PUBLISHABLE_KEY: optional(
      z.string().regex(/^sb_publishable_[A-Za-z0-9_-]+$/),
    ),
  })
  .refine(
    ({ VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY }) =>
      Boolean(VITE_SUPABASE_URL) === Boolean(VITE_SUPABASE_PUBLISHABLE_KEY),
    { message: 'Set both public Supabase variables or leave both empty' },
  );

export const phaseOneEnvironment = publicEnvironment.refine(
  ({ VITE_SUPABASE_URL }) => {
    if (!VITE_SUPABASE_URL) return true;
    if (!URL.canParse(VITE_SUPABASE_URL)) return false;
    const url = new URL(VITE_SUPABASE_URL);
    return (
      (url.origin === 'http://127.0.0.1:54321' ||
        url.origin === 'https://127.0.0.1:54321') &&
      url.pathname === '/' &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
    );
  },
  'Phase 1 accepts only the isolated loopback Supabase endpoint',
);
