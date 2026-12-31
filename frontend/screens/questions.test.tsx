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
    expect(radios.map(r => r.tabIndex)).toEqual([0, -1, -1, -1, -1]);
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

  // AI-Pilot [AAP-850]: "Other (type your answer)" switching, limits, keyboard, labels and plain-text rendering
  const other = () => screen.getByRole(document.querySelector('[role=checkbox]') ? 'checkbox' : 'radio', { name: 'Other (type your answer)' });
  const box = () => screen.getByRole('textbox', { name: /^Your answer to: / }) as HTMLTextAreaElement;
  // answers with the first option, then waits until the next question's heading replaces this one
  const answerFirstAndNext = async () => {
    const prev = screen.getByRole('heading').textContent;
    fireEvent.click(document.querySelector<HTMLElement>('[role=radio],[role=checkbox]')!);
    fireEvent.click(next());
    await waitFor(() => expect(screen.getByRole('heading').textContent).not.toBe(prev));
  };
  const toMulti = async () => {
    renderScreen();
    while (!document.querySelector('[role=checkbox]')) await answerFirstAndNext();
  };

  it('every question shows Other as its last option', async () => {
    renderScreen();
    for (let n = 0; n < 6; n++) {
      const options = Array.from(document.querySelectorAll('[role=radio],[role=checkbox]'));
      expect(options.at(-1)!.textContent).toBe('Other (type your answer)');
      if (n < 5) await answerFirstAndNext();
    }
  });

  it('single-select: option and Other are exclusive; empty or blank text keeps Next disabled', async () => {
    renderScreen();
    const radios = screen.getAllByRole('radio');
    fireEvent.click(radios[1]);
    fireEvent.click(other());
    expect(radios[1].getAttribute('aria-checked')).toBe('false');
    expect(other().getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(box());
    expect(next()).toHaveProperty('disabled', true);
    expect(screen.getByText('Write at least one character to continue.')).toBeTruthy();
    fireEvent.change(box(), { target: { value: '   ' } });
    expect(next()).toHaveProperty('disabled', true);
    fireEvent.change(box(), { target: { value: 'Brunch' } });
    expect(next()).toHaveProperty('disabled', false);
    fireEvent.click(radios[2]);
    expect(other().getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('textbox')).toBeNull();
    fireEvent.click(other());
    expect(box().value).toBe('');
  });

  it('multi-select: Other clears every pick, an option clears Other, a second click unticks Other', async () => {
    await toMulti();
    const boxes = screen.getAllByRole('checkbox');
    fireEvent.click(boxes[0]);
    fireEvent.click(boxes[1]);
    fireEvent.click(other());
    expect(boxes.slice(0, -1).every(b => b.getAttribute('aria-checked') === 'false')).toBe(true);
    expect(other().getAttribute('aria-checked')).toBe('true');
    fireEvent.change(box(), { target: { value: 'Tofu' } });
    fireEvent.click(boxes[0]);
    expect(other().getAttribute('aria-checked')).toBe('false');
    expect(boxes[0].getAttribute('aria-checked')).toBe('true');
    fireEvent.click(boxes[0]);
    fireEvent.click(other());
    fireEvent.click(other());
    expect(other().getAttribute('aria-checked')).toBe('false');
    expect(next()).toHaveProperty('disabled', true);
  });

  it('limits the box to 200 characters with a counter, labels it and renders HTML as text', async () => {
    renderScreen();
    fireEvent.click(other());
    const b = box();
    expect(b.maxLength).toBe(200);
    expect(b.getAttribute('aria-label')).toBe('Your answer to: When is your largest meal of the day?');
    expect(b.getAttribute('aria-describedby')).toBe('other-count other-hint');
    fireEvent.change(b, { target: { value: '<b>x</b>' } });
    expect(b.value).toBe('<b>x</b>');
    expect(document.querySelector('b')).toBeNull();
    expect(document.getElementById('other-count')!.textContent).toBe('8/200');
    expect(b.getAttribute('aria-describedby')).toBe('other-count');
    fireEvent.change(b, { target: { value: 'y'.repeat(250) } });
    expect(box().value.length).toBe(200);
    expect(document.getElementById('other-count')!.textContent).toBe('200/200');
  });

  it('reaches Other with arrow keys and restores typed text after Next then Back without focusing the box', async () => {
    renderScreen();
    const radios = screen.getAllByRole('radio');
    fireEvent.keyDown(radios[0], { key: 'ArrowUp' });
    expect(other().getAttribute('aria-checked')).toBe('true');
    expect(other().tabIndex).toBe(0);
    expect(document.activeElement).toBe(other());
    fireEvent.change(box(), { target: { value: 'Around 4 pm' } });
    fireEvent.click(next());
    expect(await screen.findByText('2 of 6')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(await screen.findByText('1 of 6')).toBeTruthy();
    await waitFor(() => expect(box().value).toBe('Around 4 pm'));
    expect(other().getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).not.toBe(box());
  });
});
