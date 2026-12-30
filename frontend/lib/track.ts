'use client';

// AI-Pilot [AAP-825]: anonymous funnel events; body is the name only, no cookie or storage
export type EventName = 'started' | 'consented' | 'completed' | 'pdf_downloaded' | 'client_error';

export function track(name: EventName): void {
  try {
    fetch('/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
      keepalive: true,
      credentials: 'omit',
    }).catch(() => {});
  } catch {}
}

let installed = false;
const onClientError = () => track('client_error');

// AI-Pilot [AAP-825]: idempotent global error hooks; listeners leave existing handlers intact
export function installErrorTracking(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  window.addEventListener('error', onClientError);
  window.addEventListener('unhandledrejection', onClientError);
}
