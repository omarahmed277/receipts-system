import { defineConfig } from '@playwright/test';

const preview = process.env.RECEIPT_PREVIEW_E2E === '1';

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  webServer: {
    command: preview
      ? 'pnpm --filter @receipts/desktop exec vite --host 127.0.0.1 --port 5173 --strictPort'
      : 'pnpm --filter @receipts/mobile exec vite preview --host 127.0.0.1 --port 4174 --strictPort',
    url: preview ? 'http://127.0.0.1:5173' : 'http://127.0.0.1:4174',
    env: preview ? { VITE_RECEIPT_PREVIEW: '1' } : {},
    reuseExistingServer: false,
  },
});
