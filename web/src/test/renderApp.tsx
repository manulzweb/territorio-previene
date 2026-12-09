import { render, type RenderResult } from '@testing-library/react';
import { AppProviders, createQueryClient } from '@/app/providers';
import { installFakeApi, type FakeApi, type TestRole } from './api';

export function renderApp(path: string, role: TestRole): RenderResult & { api: FakeApi } {
  const api = installFakeApi(role);
  const qc = createQueryClient();
  qc.setDefaultOptions({ queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } });
  return { api, ...render(<AppProviders queryClient={qc} initialPath={path} />) };
}
