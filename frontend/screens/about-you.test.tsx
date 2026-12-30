// @vitest-environment happy-dom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SessionProvider } from '@/lib/session';
import { go } from '@/lib/router';
import { AboutYou } from './about-you';

// AI-Pilot [AAP-829]: about-you validation, BMI, redirect and no-storage tests
vi.mock('@/lib/router', () => ({ go: vi.fn() }));

beforeAll(() => {
  // AI-Pilot [AAP-829]: happy-dom leaves cancelled WAAPI finished promises unhandled (browsers mark them handled); use motion's JS animations
  delete (Element.prototype as Partial<Element>).animate;
  window.matchMedia ??= ((query: string) => ({
    matches: false, media: query, onchange: null,
    addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => { cleanup(); vi.mocked(go).mockClear(); });

const renderScreen = (receipt: string | undefined = 'receipt-1') =>
  render(<SessionProvider initialConsentReceiptId={receipt}><AboutYou /></SessionProvider>);

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const continueButton = () => screen.getByRole('button', { name: /continue to questions/i });
const fill = (age = '30', h = '170', w = '65') => { type('Age', age); type('Height', h); type('Weight', w); };

describe('AboutYou', () => {
  it('starts empty and shows BMI 22.5 for 170 cm and 65 kg', () => {
    renderScreen();
    expect(screen.getByLabelText('Age')).toHaveProperty('value', '');
    expect(screen.getByText('Enter height and weight to see your BMI')).toBeTruthy();
    type('Height', '170');
    type('Weight', '65');
    expect(screen.getByTestId('bmi-value').textContent).toBe('22.5');
  });

  it('shows a linked inline error for age 17 and disables Continue', () => {
    renderScreen();
    fill('17');
    fireEvent.click(screen.getByRole('radio', { name: /^vegetarian/i }));
    const input = screen.getByLabelText('Age');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const errorId = input.getAttribute('aria-describedby');
    expect(errorId).toBe('age-error');
    expect(document.getElementById(errorId!)?.textContent).toBe('Enter an age from 18 to 100');
    expect(continueButton()).toHaveProperty('disabled', true);
    expect(screen.getByText('Fix the highlighted fields')).toBeTruthy();
  });

  it('needs a diet choice before Continue is enabled', () => {
    renderScreen();
    fill();
    expect(continueButton()).toHaveProperty('disabled', true);
    expect(screen.getByText('Choose a diet preference')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /^non-vegetarian/i }));
    expect(continueButton()).toHaveProperty('disabled', false);
    expect(screen.queryByText('Choose a diet preference')).toBeNull();
    expect(screen.queryByText('Fix the highlighted fields')).toBeNull();
  });

  it('redirects to consent without a consent receipt and renders no form', () => {
    const { container } = renderScreen('');
    expect(go).toHaveBeenCalledWith('consent');
    expect(container.innerHTML).toBe('');
  });

  it('stores nothing in storage, cookies or the URL', () => {
    const before = window.location.href;
    renderScreen();
    fill('42', '181', '77');
    fireEvent.click(screen.getByRole('radio', { name: /^vegetarian/i }));
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(document.cookie).toBe('');
    expect(window.location.href).toBe(before);
    for (const v of ['42', '181', '77']) expect(window.location.href).not.toContain(v);
  });

  it('keeps values across navigation but loses them under a fresh provider (reload)', () => {
    const tree = (show: boolean) => <SessionProvider initialConsentReceiptId="r">{show && <AboutYou />}</SessionProvider>;
    const { rerender, unmount } = render(tree(true));
    fill();
    rerender(tree(false));
    rerender(tree(true));
    expect(screen.getByLabelText('Height')).toHaveProperty('value', '170');
    unmount();
    renderScreen();
    expect(screen.getByLabelText('Age')).toHaveProperty('value', '');
    expect(screen.getByLabelText('Height')).toHaveProperty('value', '');
    expect(screen.getByLabelText('Weight')).toHaveProperty('value', '');
  });
});
