// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { createFormatter, createTranslator } from 'next-intl';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { getGetMyRegistrationResponseMock } from '@/lib/api/generated/endpoints/events/events.msw';
import type { NotificationDTO, RegistrationSelfDTO } from '@/lib/api/generated/model';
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
  it.each([
    ['tr', '18:00', '10:00'],
    ['en', '06:00 PM', '10:00 AM'],
  ] as const)(
    '%s: iki uzun salon ve kulüp adı saatlerle aynı metne girmez',
    async (locale, first, second) => {
      const base = getGetMyRegistrationResponseMock();
      const items = (
        [
          ['Söyleşi', 'Öğrenci Merkezi Çok Amaçlı Konferans Salonu', '2026-12-27T15:00:00Z'],
          ['Kariyer Günleri', 'Merkez Kütüphane Etkinlik ve Eğitim Odası', '2026-12-29T07:00:00Z'],
        ] as const
      ).map(([title, location_name, starts_at], index): RegistrationSelfDTO => ({
        ...base,
        registration_id: `kayit-${index}`,
        status: 'confirmed',
        event: {
          ...base.event,
          title,
          location_name,
          starts_at,
          status: 'published',
          display_timezone: 'Europe/Istanbul',
          org: {
            org_id: 'c1',
            kind: 'club',
            name: 'Güzel Sanatlar ve Görsel İletişim Tasarımı Kulübü',
            slug: 'gsk',
            logo_url: SIGNED,
          },
        },
      }));
      const { container } = renderWithProviders(await RegistrationList({ items }), { locale });
      const rows = screen.getAllByRole('listitem');
      expect(rows).toHaveLength(2);
      items.forEach(({ registration_id, event }, index) => {
        const row = within(rows[index]!);
        const time = row.getByText(index === 0 ? first : second, { selector: 'time' });
        expect(time.getAttribute('datetime')).toBe(event.starts_at);
        expect(row.getByText(event.location_name!, { selector: 'p' })).toBeTruthy();
        expect(row.getByText(event.org!.name, { selector: 'p' })).toBeTruthy();
        expect(row.getByRole('link', { name: event.title }).getAttribute('href')).toBe(
          `/biletler/${registration_id}`,
        );
      });
      expect(container.innerHTML).not.toContain(SIGNED);
    },
  );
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
