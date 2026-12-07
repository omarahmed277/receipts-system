import type { CapacitorConfig } from '@capacitor/cli';

export default {
  appId: 'org.receipts.collector',
  appName: 'إدارة الإيصالات',
  webDir: 'dist',
  server: { androidScheme: 'https' },
} satisfies CapacitorConfig;
