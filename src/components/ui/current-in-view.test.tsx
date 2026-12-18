// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithProviders } from '@/test/render';

import { LinkTabs } from './link-tabs';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const rect = (left: number, width: number) =>
  DOMRect.fromRect({ x: left, y: 0, width, height: 44 });

/** jsdom yerleşim yapmaz: şerit 0–328 px, seçili sekme verilen yerde. */
function layout(currentLeft: number) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return this.tagName === 'UL' ? rect(0, 328) : rect(currentLeft, 80);
  });
}

const ui = () =>
  renderWithProviders(
    <LinkTabs
      label="Toplama"
      value="cikislar"
      items={['kaynaklar', 'kuyruk', 'cikislar'].map((value) => ({
        value,
        href: `/${value}`,
        label: value,
      }))}
    />,
  );

afterEach(() => vi.restoreAllMocks());

describe('LinkTabs seçili sekmeyi görünür alana getirir (WEB-142)', () => {
  it('ekran dışındaki seçili sekme şeridin ortasına kayar; sayfa kaymaz', () => {
    layout(400);
    const page = vi.spyOn(window, 'scrollTo');
    ui();
    expect(screen.getByRole('list').scrollLeft).toBe(400 - (328 - 80) / 2);
    expect(page).not.toHaveBeenCalled();
  });

  it('seçili sekme zaten görünüyorsa şerit yerinde kalır', () => {
    layout(100);
    ui();
    expect(screen.getByRole('list').scrollLeft).toBe(0);
  });
});
