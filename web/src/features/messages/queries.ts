import { queryOptions } from '@tanstack/react-query';
import { api, unwrap } from '@/lib/api/client';
import type { RiskLevel } from '@/lib/api/types';
import type {
  MessageChannel,
  MessagePage,
  MessageStatus,
  MessagesDashboard,
  OutboundMessage,
  TemplatePreview,
} from './types';

export const messageQueries = {
  dashboard: () =>
    queryOptions({
      queryKey: ['messages', 'dashboard'],
      staleTime: 0,
      refetchInterval: 10_000,
      queryFn: async ({ signal }) =>
        unwrap(await api.GET('/messages/dashboard', { signal })) as MessagesDashboard,
    }),
  list: (filter: {
    status?: MessageStatus | undefined;
    channel?: MessageChannel | undefined;
    offset: number;
  }) =>
    queryOptions({
      queryKey: ['messages', 'list', filter],
      staleTime: 0,
      queryFn: async ({ signal }) =>
        unwrap(
          await api.GET('/messages', {
            signal,
            params: {
              query: {
                limit: 25,
                offset: filter.offset,
                ...(filter.status ? { status: filter.status } : {}),
                ...(filter.channel ? { channel: filter.channel } : {}),
              },
            },
          }),
        ) as MessagePage,
    }),
  detail: (messageId: string) =>
    queryOptions({
      queryKey: ['messages', 'detail', messageId],
      queryFn: async ({ signal }) =>
        unwrap(
          await api.GET('/messages/{messageId}', { signal, params: { path: { messageId } } }),
        ) as OutboundMessage,
    }),
  preview: (channel: MessageChannel, level: RiskLevel) =>
    queryOptions({
      queryKey: ['messages', 'preview', channel, level],
      queryFn: async ({ signal }) =>
        unwrap(
          await api.GET('/messages/templates/{channel}/{level}/preview', {
            signal,
            params: { path: { channel, level } },
          }),
        ) as TemplatePreview,
    }),
};
