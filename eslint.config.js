import eslint from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default [
  {
    ignores: [
      '**/dist/**',
      '**/dist-electron/**',
      '**/release/**',
      '.cache/**',
      'test-results/**',
      'playwright-report/**',
      'apps/mobile/android/**',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{js,mjs,ts,tsx,cts}'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
