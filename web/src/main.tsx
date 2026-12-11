import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/config/env';
import './index.css';
import { AppProviders } from './app/providers';
import { registerServiceWorker } from './lib/push/browser';

const el = document.getElementById('root');
if (!el) throw new Error('No se encontró #root');
createRoot(el).render(
  <StrictMode>
    <AppProviders />
  </StrictMode>,
);

// The service worker shows push alerts and makes the family page installable. Production only: in development it
// would keep serving stale files to the dev server.
if (import.meta.env.PROD)
  window.addEventListener('load', () => void registerServiceWorker().catch(() => undefined));
