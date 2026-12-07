import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

import { phaseOneEnvironment } from '@receipts/validation';

export default defineConfig(({ mode }) => {
  phaseOneEnvironment.parse(loadEnv(mode, process.cwd()));
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'mobile-production-csp',
        apply: 'build',
        transformIndexHtml: () => [
          {
            tag: 'meta',
            attrs: {
              'http-equiv': 'Content-Security-Policy',
              content:
                "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src http://127.0.0.1:54321 https://127.0.0.1:54321; object-src 'none'; base-uri 'none'; form-action 'none'",
            },
            injectTo: 'head-prepend',
          },
        ],
      },
    ],
    server: { host: '127.0.0.1', port: 5174, strictPort: true },
  };
});
