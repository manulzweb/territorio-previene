import { App as AntApp, ConfigProvider } from 'antd';
import esES from 'antd/locale/es_ES';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from '@tanstack/react-router';
import { useMemo } from 'react';
import { setUnauthorizedListener, shouldRetry } from '@/shared/api/client';
import { sessionQuery } from '@/features/auth/session';
import { appTheme } from '@/theme';
import { ThemeVars } from '@/theme/ThemeVars';
import { createAppRouter } from './router';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: shouldRetry, staleTime: 30_000, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
}

export function AppProviders({ queryClient }: { queryClient?: QueryClient }) {
  const qc = useMemo(() => queryClient ?? createQueryClient(), [queryClient]);
  const router = useMemo(() => createAppRouter(qc), [qc]);
  // Gestión centralizada: ante un 401 de cualquier petición se invalida la sesión y se vuelve a /login.
  useMemo(() => {
    setUnauthorizedListener(() => {
      qc.setQueryData(sessionQuery.queryKey, null);
      if (!['/login', '/publico'].includes(window.location.pathname)) void router.navigate({ to: '/login' });
    });
  }, [qc, router]);
  return (
    <ConfigProvider theme={appTheme} locale={esES} componentSize="middle">
      <ThemeVars />
      <AntApp style={{ height: '100%' }}>
        <QueryClientProvider client={qc}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      </AntApp>
    </ConfigProvider>
  );
}
