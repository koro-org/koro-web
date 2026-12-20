// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { PWA_COLORS } from '@/features/pwa/theme';
import en from '@/messages/en.json';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import type { ThemeChoice } from './theme';
import { ThemeMenu } from './theme-menu';
import { ThemeProvider } from './theme-provider';

const T = tr.theme;

function renderMenu(initial: ThemeChoice, locale: 'tr' | 'en' = 'tr') {
  return renderWithProviders(
    <ThemeProvider initial={initial}>
      <ThemeMenu />
    </ThemeProvider>,
    { locale },
  );
}

function metas() {
  return [...document.querySelectorAll('meta[name="theme-color"]')].map((meta) => ({
    media: meta.getAttribute('media'),
    content: meta.getAttribute('content'),
  }));
}

async function choose(label: string) {
  await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${T.label}:`) }));
  const menu = await screen.findByRole('menu');
  await userEvent.click(within(menu).getByRole('menuitemradio', { name: label }));
}

afterEach(() => {
  document.cookie = 'koro_tema=; Max-Age=0; Path=/';
  delete document.documentElement.dataset.theme;
});

describe('ThemeMenu (WEB-183)', () => {
  it('düğme adı seçimi söyler; menüde üç radyo, seçili olan işaretli', async () => {
    renderMenu('gece');
    const trigger = screen.getByRole('button', { name: `${T.label}: ${T.choices.gece}` });
    trigger.focus();
    await userEvent.keyboard('{Enter}');
    const menu = await screen.findByRole('menu');
    const items = within(menu).getAllByRole('menuitemradio');
    expect(items.map((item) => item.textContent)).toEqual([
      T.choices.sistem,
      T.choices.beyaz,
      T.choices.gece,
    ]);
    expect(items.map((item) => item.getAttribute('aria-checked'))).toEqual([
      'false',
      'false',
      'true',
    ]);
    expect(within(menu).getByText(T.label)).toBeTruthy();
  });

  it('Gece: çerez yazılır, <html data-theme="gece">, tek theme-color; Sistem: çerez ve öznitelik silinir', async () => {
    renderMenu('sistem');
    expect(metas()).toHaveLength(2);

    await choose(T.choices.gece);
    expect(document.cookie).toContain('koro_tema=gece');
    expect(document.documentElement.dataset.theme).toBe('gece');
    expect(metas()).toEqual([{ media: null, content: PWA_COLORS.dark.theme }]);
    expect(screen.getByRole('button', { name: `${T.label}: ${T.choices.gece}` })).toBeTruthy();

    await choose(T.choices.beyaz);
    expect(document.cookie).toContain('koro_tema=beyaz');
    expect(document.documentElement.dataset.theme).toBe('beyaz');
    expect(metas()).toEqual([{ media: null, content: PWA_COLORS.light.theme }]);

    await choose(T.choices.sistem);
    expect(document.cookie).not.toContain('koro_tema');
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(metas().map((meta) => meta.media)).toEqual([
      '(prefers-color-scheme: light)',
      '(prefers-color-scheme: dark)',
    ]);
  });

  it('İngilizce metinler', () => {
    renderMenu('beyaz', 'en');
    expect(
      screen.getByRole('button', { name: `${en.theme.label}: ${en.theme.choices.beyaz}` }),
    ).toBeTruthy();
  });
});
