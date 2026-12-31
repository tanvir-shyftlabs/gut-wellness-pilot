// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, type ReactNode } from 'react';
import { SessionProvider, useSession, type Basics } from '@/lib/session';
import { go } from '@/lib/router';
import { Questions } from './questions';

// AI-Pilot [AAP-833, AAP-851]: keyboard answering, back, progress, no-storage and finish tests
vi.mock('@/lib/router', () => ({ go: vi.fn() }));

beforeAll(() => {
  delete (Element.prototype as Partial<Element>).animate;
  window.matchMedia ??= ((query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => { cleanup(); vi.mocked(go).mockClear(); });

// AI-Pilot [AAP-844]: seed basics and diet so the prerequisite guard lets questions render
const filled: Basics = { age: 30, gender: 'Female', heightCm: 165, weightKg: 60 };
function Seed({ basics, diet, children }: { basics?: Basics; diet?: boolean; children: ReactNode }) {
  const { setBasics, setDiet } = useSession();
  useEffect(() => { if (basics) setBasics(basics); if (diet) setDiet('Vegetarian'); }, [basics, diet, setBasics, setDiet]);
  return children;
}
const renderScreen = () => render(
  <SessionProvider initialConsentReceiptId="WR-0123456789ABCDEFGHJKMNPQRS"><Seed basics={filled} diet><Questions /></Seed></SessionProvider>,
);
const next = () => screen.getByRole('button', { name: /next question|make my report/i });

describe('Questions', () => {
  // AI-Pilot [AAP-844]: missing prerequisites redirect without showing question content
  it('redirects to consent without a consent receipt', async () => {
    const { container } = render(<SessionProvider><Seed basics={filled} diet><Questions /></Seed></SessionProvider>);
    await waitFor(() => expect(go).toHaveBeenCalledWith('consent'));
    expect(container.innerHTML).toBe('');
  });

  it('redirects to about-you with a receipt but no basics or diet', async () => {
    const receipt = 'WR-0123456789ABCDEFGHJKMNPQRS';
    const { container, unmount } = render(<SessionProvider initialConsentReceiptId={receipt}><Seed diet><Questions /></Seed></SessionProvider>);
    await waitFor(() => expect(go).toHaveBeenCalledWith('about-you'));
    expect(container.innerHTML).toBe('');
    unmount(); vi.mocked(go).mockClear();
    render(<SessionProvider initialConsentReceiptId={receipt}><Seed basics={filled}><Questions /></Seed></SessionProvider>);
    await waitFor(() => expect(go).toHaveBeenCalledWith('about-you'));
    expect(go).not.toHaveBeenCalledWith('consent');
  });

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
    expect(screen.getByText('1 of 8')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('radio')[2]);
    fireEvent.click(next());
    expect(await screen.findByText('2 of 8')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText('1 of 8')).toBeTruthy();
    expect((await screen.findAllByRole('radio'))[2].getAttribute('aria-checked')).toBe('true');
  });

  it('stores nothing in the URL or storage and finishes to generating', async () => {
    localStorage.clear(); sessionStorage.clear();
    renderScreen();
    let prev = '';
    for (let n = 0; n < 8; n++) {
      await waitFor(() => expect(screen.getByRole('heading').textContent).not.toBe(prev));
      prev = screen.getByRole('heading').textContent!;
      fireEvent.click(document.querySelector<HTMLElement>('[role=radio],[role=checkbox]')!);
      fireEvent.click(next());
      if (n < 7) await screen.findByText(`${n + 2} of 8`);
    }
    expect(go).toHaveBeenCalledWith('generating');
    expect(window.location.search).toBe('');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });
});
