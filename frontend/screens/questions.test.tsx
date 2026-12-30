// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SessionProvider } from '@/lib/session';
import { go } from '@/lib/router';
import { Questions } from './questions';

// AI-Pilot [AAP-833]: keyboard answering, back, progress, no-storage and finish tests
vi.mock('@/lib/router', () => ({ go: vi.fn() }));

beforeAll(() => {
  delete (Element.prototype as Partial<Element>).animate;
  window.matchMedia ??= ((query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => { cleanup(); vi.mocked(go).mockClear(); });

const renderScreen = () => render(<SessionProvider><Questions /></SessionProvider>);
const next = () => screen.getByRole('button', { name: /next question|make my report/i });

describe('Questions', () => {
  it('answers a radio group with arrow keys, named by the heading', async () => {
    renderScreen();
    const group = screen.getByRole('radiogroup', { name: 'When is your largest meal of the day?' });
    expect(group).toBeTruthy();
    const radios = screen.getAllByRole('radio');
    expect(radios.map(r => r.tabIndex)).toEqual([0, -1, -1, -1]);
    expect(next()).toHaveProperty('disabled', true);
    fireEvent.keyDown(radios[0], { key: 'ArrowDown' });
    expect(radios[1].getAttribute('aria-checked')).toBe('true');
    expect(radios[1].tabIndex).toBe(0);
    expect(document.activeElement).toBe(radios[1]);
    expect(next()).toHaveProperty('disabled', false);
  });

  it('keeps the earlier answer after Next then Back and updates progress', async () => {
    renderScreen();
    expect(screen.getByText('1 of 6')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('radio')[2]);
    fireEvent.click(next());
    expect(await screen.findByText('2 of 6')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText('1 of 6')).toBeTruthy();
    expect((await screen.findAllByRole('radio'))[2].getAttribute('aria-checked')).toBe('true');
  });

  it('stores nothing in the URL or storage and finishes to generating', async () => {
    localStorage.clear(); sessionStorage.clear();
    renderScreen();
    let prev = '';
    for (let n = 0; n < 6; n++) {
      await waitFor(() => expect(screen.getByRole('heading').textContent).not.toBe(prev));
      prev = screen.getByRole('heading').textContent!;
      fireEvent.click(document.querySelector<HTMLElement>('[role=radio],[role=checkbox]')!);
      fireEvent.click(next());
      if (n < 5) await screen.findByText(`${n + 2} of 6`);
    }
    expect(go).toHaveBeenCalledWith('generating');
    expect(window.location.search).toBe('');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
