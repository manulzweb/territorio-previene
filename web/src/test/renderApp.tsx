import { render, type RenderResult } from '@testing-library/react';
import { AppProviders, createQueryClient } from '@/app/providers';
import { setMockUser } from '@/mocks/session';

export function renderApp(path: string, user: string | null): RenderResult {
  setMockUser(user);
  window.history.replaceState({}, '', path);
  return render(<AppProviders queryClient={createQueryClient()} />);
}
