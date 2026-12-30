// AI-Pilot [AAP-825]: track() sends the name only; error hooks are idempotent
import { beforeEach, expect, it, vi } from 'vitest';

const listeners: Record<string, (() => void)[]> = {};
const fetchMock = vi.fn();

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockReset().mockResolvedValue({ status: 204 });
  for (const k of Object.keys(listeners)) delete listeners[k];
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('window', {
    addEventListener: (t: string, fn: () => void) => (listeners[t] ||= []).push(fn),
  });
});

it('sends only the name with keepalive and no credentials', async () => {
  const { track } = await import('./track');
  track('started');
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('/api/events');
  expect(JSON.parse(init.body)).toEqual({ name: 'started' });
  expect(init.keepalive).toBe(true);
  expect(init.credentials).toBe('omit');
});

it('never throws on a rejected fetch or a 503', async () => {
  const { track } = await import('./track');
  fetchMock.mockRejectedValueOnce(new Error('net'));
  expect(() => track('started')).not.toThrow();
  fetchMock.mockResolvedValueOnce({ status: 503 });
  expect(() => track('completed')).not.toThrow();
  await Promise.resolve();
});

it('installErrorTracking sends client_error once, even if installed twice', async () => {
  const { installErrorTracking } = await import('./track');
  installErrorTracking();
  installErrorTracking();
  expect(listeners.error).toHaveLength(1);
  expect(listeners.unhandledrejection).toHaveLength(1);
  listeners.error[0]();
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ name: 'client_error' });
});
