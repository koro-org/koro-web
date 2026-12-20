// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { hasSessionCookie } from '@/lib/api/server';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';
import { resolveServerTree } from '@/test/server-tree';

import { loadViewerOnlineUrl } from '../server/viewer';
import { OnlineJoin } from './online-join';

vi.mock('@/lib/api/server', () => ({ hasSessionCookie: vi.fn(async () => true) }));
vi.mock('../server/viewer', () => ({ loadViewerOnlineUrl: vi.fn(async () => undefined) }));

const D = tr.events.detail;
const EVENT_ID = '0192f0a4-7b1c-7d2e-8f3a-123456789abc';

async function renderOnline() {
  const tree = await resolveServerTree(OnlineJoin({ eventId: EVENT_ID }));
  return renderWithProviders(tree as ReactElement);
}

/** WEB-175 K01: onaylı öğrenci herkese açık etkinliğin sayfasında toplantı bağlantısını görür. */
describe('OnlineJoin (public sayfanın çevrim içi deliği)', () => {
  it('onaylı katılımcı: "Çevrim içi katıl" yeni sekmede, sıralama sinyali yok', async () => {
    vi.mocked(loadViewerOnlineUrl).mockResolvedValueOnce('https://meet.example/go');
    await renderOnline();
    const link = screen.getByRole('link', { name: 'Çevrim içi katıl' });
    expect(link.getAttribute('href')).toBe('https://meet.example/go');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('adres yoksa, güvensizse ya da oturum yoksa yalnız "bağlantı kayıttan sonra"', async () => {
    await renderOnline();
    expect(screen.getByText(D.onlineAfterRegistration)).toBeTruthy();

    vi.mocked(loadViewerOnlineUrl).mockResolvedValueOnce('javascript:alert(1)');
    const { container } = await renderOnline();
    expect(container.querySelector('a')).toBeNull();

    vi.mocked(hasSessionCookie).mockResolvedValueOnce(false);
    vi.mocked(loadViewerOnlineUrl).mockClear();
    await renderOnline();
    expect(loadViewerOnlineUrl).not.toHaveBeenCalled();
  });
});
