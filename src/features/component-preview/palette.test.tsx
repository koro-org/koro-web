// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import tr from '@/messages/tr.json';

import { renderWithProviders } from '@/test/render';

import { OverlayDemos } from './overlays';

// cmdk liste yüksekliği için ResizeObserver kullanır; jsdom'da yok.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollIntoView ??= () => {};

describe('önizleme komut paleti', () => {
  it('Ctrl+K paleti açar', async () => {
    renderWithProviders(<OverlayDemos />);
    await act(async () => {
      fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    });
    expect(screen.getByRole('dialog', { name: 'Komut paleti' })).toBeTruthy();
  });

  // WEB-106: e2e ⌘K'ya basmadan önce düğmedeki işareti bekler; işaret sunucu HTML'inde yok, hidrasyondan sonra var
  // ve o anda kısayol dinleyicisi bağlı.
  it('kısayol hazır işareti yalnız hidrasyondan sonra konur', async () => {
    const ui = (
      <NextIntlClientProvider locale="tr" messages={tr} timeZone="Europe/Istanbul">
        <OverlayDemos />
      </NextIntlClientProvider>
    );
    const html = renderToString(ui);
    expect(html).toContain('aria-keyshortcuts');
    expect(html).not.toContain('data-shortcut-ready');

    const container = document.createElement('div');
    container.innerHTML = html;
    document.body.appendChild(container);
    await act(async () => {
      render(ui, { container, hydrate: true });
    });
    expect(
      container.querySelector('button[aria-keyshortcuts][data-shortcut-ready]'),
    ).not.toBeNull();
    await act(async () => {
      fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    });
    expect(screen.getByRole('dialog', { name: 'Komut paleti' })).toBeTruthy();
  });
});
