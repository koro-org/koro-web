// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import type { FollowItemDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

import { notificationsEmptyKind } from '../empty';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTranslations: async (arg?: string | { namespace?: string }) =>
    createTranslator({
      locale: 'tr',
      messages: tr,
      namespace: (typeof arg === 'string' ? arg : arg?.namespace) as never,
    }),
}));

const { NotificationsEmpty } = await import('./notifications-empty');

const P = tr.notifications.page;
const follow = (notify: boolean) => ({ notify }) as FollowItemDTO;

describe('notificationsEmptyKind (WEB-178, UX ogrenci-bildirim-yonu)', () => {
  it('takip yok ya da takipler okunamadı → kulüp keşfi', () => {
    expect(notificationsEmptyKind({ items: [] })).toBe('discover');
    expect(notificationsEmptyKind(null)).toBe('discover');
  });

  it('takip edilen her kulübün bildirimi kapalı → tercihler (yeniden kulüp önerilmez)', () => {
    expect(notificationsEmptyKind({ items: [follow(false), follow(false)] })).toBe('allOff');
  });

  it('bildirimi açık takip var ya da liste ilk sayfaya sığmadı → yeni haber yok', () => {
    expect(notificationsEmptyKind({ items: [follow(false), follow(true)] })).toBe('quiet');
    // Sonraki sayfada açık takip olabilir: "hepsi kapalı" denmez.
    expect(notificationsEmptyKind({ items: [follow(false)], next_cursor: 'c2' })).toBe('quiet');
  });
});

describe('NotificationsEmpty', () => {
  async function draw(kind: Parameters<typeof NotificationsEmpty>[0]['kind']) {
    renderWithProviders((await NotificationsEmpty({ kind })) as ReactElement);
  }

  it('takibi olmayan hesap kulüp keşfine ulaşır', async () => {
    await draw('discover');
    expect(screen.getByText(P.emptyBodies.discover)).toBeTruthy();
    expect(screen.getByRole('link', { name: P.discoverClubs }).getAttribute('href')).toBe(
      '/kulupler',
    );
  });

  it('bildirimlerini kapatmış hesap bunu okur ve doğrudan tercihlerine (Kulüplerim › Takip) gider', async () => {
    await draw('allOff');
    expect(screen.getByText(P.emptyBodies.allOff)).toBeTruthy();
    expect(screen.queryByRole('link', { name: P.discoverClubs })).toBeNull();
    expect(screen.getByRole('link', { name: P.manageNotifications }).getAttribute('href')).toBe(
      '/kuluplerim',
    );
  });

  it('bildirimi açık takibi olan hesaba keşif değil tercihler bağlantısı', async () => {
    await draw('quiet');
    expect(screen.getByText(P.emptyBodies.quiet)).toBeTruthy();
    expect(screen.getByRole('link', { name: P.manageNotifications })).toBeTruthy();
  });
});
