// @vitest-environment jsdom
import { act, fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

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
});
