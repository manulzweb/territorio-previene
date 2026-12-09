import '@fontsource-variable/inter';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/config/env';
import './theme/theme.css';
import { AppProviders } from './app/providers';

async function start() {
  // Comparación estática: en builds sin mocks el bundler elimina MSW y los fixtures del paquete.
  if (import.meta.env.VITE_USE_MOCKS === 'true') {
    const { worker } = await import('./mocks/browser');
    await worker.start({ onUnhandledFrame: 'bypass', serviceWorker: { url: '/mockServiceWorker.js' } });
  }
  const el = document.getElementById('root');
  if (!el) throw new Error('No se encontró #root');
  createRoot(el).render(
    <StrictMode>
      <AppProviders />
    </StrictMode>,
  );
}
void start();
