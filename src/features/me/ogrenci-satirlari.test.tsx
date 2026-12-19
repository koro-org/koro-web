// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { getGetMyRegistrationResponseMock } from '@/lib/api/generated/endpoints/events/events.msw';
import type { NotificationDTO } from '@/lib/api/generated/model';
import tr from '@/messages/tr.json';
import { renderWithProviders } from '@/test/render';

/** Öğrenci ekranlarının BE-242 alanları: Biletler satırında düzenleyen, bildirimde kaynak kuruluş. */
vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);
vi.mock('next-intl/server', () => ({
  getTimeZone: async () => 'Europe/Istanbul',
  getFormatter: async () => createFormatter({ locale: 'tr', timeZone: 'Europe/Istanbul' }),
  getTranslations: async (namespace?: string) =>
    createTranslator({ locale: 'tr', messages: tr, namespace: namespace as never }),
}));
vi.mock('@/features/auth/server/current-user', () => ({
  getCurrentUser: async () => ({ memberships: [], platform_roles: [] }),
}));
vi.mock('@/features/clubs/data', () => ({ loadClub: async () => null }));

const { RegistrationList } = await import('@/features/my-events/components/registration-list');
const { NotificationList } = await import('@/features/notifications/components/notification-list');

const SIGNED = 'https://s3.ornek.test/logo?sig=gizli';

describe('Biletler satırı', () => {
  it('"düzenleyen · yer · saat"', async () => {
    const base = getGetMyRegistrationResponseMock();
    const item = {
      ...base,
      event: {
        ...base.event,
        title: 'Kil Atölyesi',
        location_name: 'Kulüp odası',
        starts_at: '2026-12-07T15:30:00Z',
        display_timezone: 'Europe/Istanbul' as const,
        org: {
          org_id: 'c1',
          kind: 'club' as const,
          name: 'Güzel Sanatlar Kulübü',
          slug: 'gsk',
          logo_url: SIGNED,
        },
      },
    };
    const { container } = renderWithProviders(
      (await RegistrationList({ items: [item] })) as ReactElement,
    );
    expect(screen.getByText('Güzel Sanatlar Kulübü · Kulüp odası · 18:30')).toBeTruthy();
    expect(container.innerHTML).not.toContain(SIGNED);
  });
});

describe('bildirim kaynağı', () => {
  const now = new Date().toISOString();
  const note = (over: Partial<NotificationDTO>): NotificationDTO => ({
    notification_id: 'n1',
    kind: 'events.registration_confirmed',
    title: 'Kaydın onaylandı',
    created_at: now,
    ...over,
  });
  const row = async (over: Partial<NotificationDTO>) => {
    const view = renderWithProviders(
      (await NotificationList({ items: [note(over)] })) as ReactElement,
    );
    const item = within(view.container).getByRole('listitem');
    const result = { text: item.textContent ?? '', html: item.innerHTML };
    view.unmount();
    return result;
  };
  const source_org = { org_id: 'c1', name: 'Güzel Sanatlar', logo_url: SIGNED };

  it('kuruluşun adı ve baş harfli amblemi; imzalı logo adresi sayfaya girmez', async () => {
    const { text, html } = await row({ source_org });
    expect(text).toContain('GS');
    expect(text).toMatch(/Güzel Sanatlar.*Kaydın onaylandı/);
    expect(text.match(/Güzel Sanatlar/g)).toHaveLength(1);
    expect(html).not.toContain(SIGNED);
  });

  it('mesaj bildiriminde simge kalır; adı okunamayan kuruluşta da simge', async () => {
    const message = await row({ kind: 'messaging.contact_request_received', source_org });
    expect(message.html).not.toContain('data-slot="amblem"');
    expect(message.text).toMatch(/Güzel Sanatlar.*Kaydın onaylandı/);
    const nameless = await row({ source_org: { org_id: 'c1' } });
    expect(nameless.html).not.toContain('data-slot="amblem"');
    expect(nameless.text).not.toContain(' · ');
  });
});
