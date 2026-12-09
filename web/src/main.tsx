import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/config/env';
import './index.css';
import { AppProviders } from './app/providers';

const el = document.getElementById('root');
if (!el) throw new Error('No se encontró #root');
createRoot(el).render(
  <StrictMode>
    <AppProviders />
  </StrictMode>,
);
