// @vitest-environment happy-dom
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { go } from '@/lib/router';
import { track } from '@/lib/track';

// AI-Pilot [AAP-829]: welcome start tracking and reduced-motion tests
vi.mock('@/lib/router', () => ({ go: vi.fn() }));
vi.mock('@/lib/track', () => ({ track: vi.fn() }));

beforeAll(() => {
  // AI-Pilot [AAP-829]: happy-dom leaves cancelled WAAPI finished promises unhandled (browsers mark them handled); use motion's JS animations
  delete (Element.prototype as Partial<Element>).animate;
  // Every query matches, so prefers-reduced-motion: reduce is on for this file.
  window.matchMedia = ((query: string) => ({
    matches: query.includes('prefers-reduced-motion'), media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

describe('Welcome', () => {
  it('shows the start button at once under reduced motion, tracks once and routes to consent', async () => {
    const { Welcome } = await import('./welcome');
    render(<Welcome />);
    const button = screen.getByText('Start my assessment');
    let el: HTMLElement | null = button;
    for (; el; el = el.parentElement) expect(el.style.opacity === '0').toBe(false);
    fireEvent.click(button);
    expect(track).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith('started');
    expect(go).toHaveBeenCalledWith('consent');
    expect(vi.mocked(track).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(go).mock.invocationCallOrder[0]);
  });
});
