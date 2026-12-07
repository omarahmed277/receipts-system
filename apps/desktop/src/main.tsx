import { createRoot } from 'react-dom/client';
import { AuthenticatedShell } from '@receipts/ui';
import { createAuthentication } from '@receipts/authentication';
import { phaseOneEnvironment } from '@receipts/validation';
import './styles.css';

const environment = phaseOneEnvironment.parse({
  VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
  VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
});
const { VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: key } =
  environment;
const auth = url && key ? createAuthentication(url, key) : null;
const root = document.getElementById('root');
if (!root) throw new Error('Missing application root');
const renderer = createRoot(root);
if (
  import.meta.env.MODE === 'prototype' ||
  (import.meta.env.DEV && import.meta.env.VITE_RECEIPT_PREVIEW === '1')
) {
  void import('./preview/institution').then(({ default: WindowsPreview }) =>
    renderer.render(<WindowsPreview />),
  );
} else {
  renderer.render(<AuthenticatedShell auth={auth} platform="desktop" />);
}
