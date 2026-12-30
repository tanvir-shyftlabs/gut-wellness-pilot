import { describe, expect, it, vi } from 'vitest';

// AI-Pilot [AAP-844]: Next 16 passes params as a Promise; Page must await it
vi.mock('./screen-view', () => ({ ScreenView: () => null }));

describe('[screen] page', () => {
  it('awaits params and passes the screen id to ScreenView', async () => {
    const { default: Page } = await import('./page');
    const el = await (Page as unknown as (p: { params: Promise<{ screen: string }> }) => Promise<{ props: { id: string } }>)({
      params: Promise.resolve({ screen: 'consent' }),
    });
    expect(el.props.id).toBe('consent');
  });
});
