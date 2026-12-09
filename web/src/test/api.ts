import { vi } from 'vitest';
import { createReplayState, replay, type ReplayState, type TestRole } from './replay';

export type { TestRole };
export type FakeApi = ReplayState;

/** Puts the recorded-engine replay behind `fetch` for component tests. */
export function installFakeApi(role: TestRole): FakeApi {
  const state = createReplayState(role);
  vi.mocked(globalThis.fetch).mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const req =
      input instanceof Request ? input : new Request(new URL(String(input), 'http://localhost'), init);
    const text = req.method === 'GET' ? '' : await req.text();
    const r = replay(state, req.method.toUpperCase(), new URL(req.url), text ? JSON.parse(text) : undefined);
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), {
      status: r.status,
      headers: { 'content-type': 'application/json' },
    });
  });
  return state;
}
