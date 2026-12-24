import { createRoot } from 'react-dom/client';
import { AuthenticatedShell } from '@receipts/ui';
import { createAuthentication } from '@receipts/authentication';
import { phaseOneEnvironment } from '@receipts/validation';
import { Capacitor } from '@capacitor/core';
import { SyntheticApp } from './SyntheticApp';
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
createRoot(root).render(
  Capacitor.isNativePlatform() &&
    Capacitor.isPluginAvailable('SyntheticRepository') ? (
    <SyntheticApp />
  ) : (
    <AuthenticatedShell auth={auth} platform="mobile" />
  ),
);
