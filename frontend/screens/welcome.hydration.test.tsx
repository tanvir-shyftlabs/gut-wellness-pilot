// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot, type Root } from 'react-dom/client';

// AI-Pilot [AAP-844]: prerendered welcome hydrates with reduced motion on, without a mismatch
const motionPref = vi.hoisted(() => ({ reduce: null as boolean | null }));
vi.mock('motion/react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('motion/react')>()),
  // The server has no media query (null); the browser then reports reduce.
  useReducedMotion: () => motionPref.reduce,
}));
vi.mock('@/lib/router', () => ({ go: vi.fn() }));
vi.mock('@/lib/track', () => ({ track: vi.fn() }));

beforeAll(() => {
  // happy-dom leaves cancelled WAAPI finished promises unhandled; use motion's JS animations
  delete (Element.prototype as Partial<Element>).animate;
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion'), media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ''; vi.restoreAllMocks(); });

describe('Welcome hydration', () => {
  it('hydrates the prerendered HTML under reduced motion with no errors, then shows the plain word', async () => {
    const { Welcome } = await import('./welcome');
    motionPref.reduce = null;
    const container = document.createElement('div');
    container.innerHTML = renderToString(<Welcome />);
    document.body.appendChild(container);

    motionPref.reduce = true;
    const errors: unknown[] = [];
    const warnings: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...args) => { warnings.push(String(args[0])); });
    await act(async () => {
      root = hydrateRoot(container, <Welcome />, { onRecoverableError: (e) => errors.push(e) });
    });
    // Recoverable errors are what production reports as React #418/#423/#425.
    expect(errors).toEqual([]);
    expect(warnings.filter((w) => /Hydration failed|Expected server HTML|Text content did not match|did not expect server HTML/.test(w))).toEqual([]);
    // After mount the reduced-motion version renders: one plain span, no per-letter spans.
    const word = container.querySelector('h1 span.inline-block.relative');
    expect(word?.querySelectorAll('span')).toHaveLength(0);
    expect(word?.textContent).toBe('gut');
  });
});
