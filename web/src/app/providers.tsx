import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryHistory } from '@tanstack/react-router';
import { useMemo } from 'react';
import { setUnauthorizedListener, shouldRetry } from '@/lib/api/client';
import { sessionQuery } from '@/lib/auth/session';
import { CivicThemeProvider } from '@/theme/Provider';
import { createAppRouter } from './router';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 60_000, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}

export function AppProviders({
  queryClient,
  initialPath,
}: {
  queryClient?: QueryClient;
  initialPath?: string;
}) {
  const qc = useMemo(() => queryClient ?? createQueryClient(), [queryClient]);
  const router = useMemo(
    () =>
      createAppRouter(qc, initialPath ? createMemoryHistory({ initialEntries: [initialPath] }) : undefined),
    [qc, initialPath],
  );
  // Centralized handling: any 401 clears the session and sends the user to /login.
  useMemo(() => {
    setUnauthorizedListener(() => {
      qc.setQueryData(sessionQuery.queryKey, null);
      if (!['/login', '/public'].includes(router.state.location.pathname))
        void router.navigate({ to: '/login' });
    });
  }, [qc, router]);
  return (
    <QueryClientProvider client={qc}>
      <CivicThemeProvider>
        <RouterProvider router={router} />
      </CivicThemeProvider>
    </QueryClientProvider>
  );
}
