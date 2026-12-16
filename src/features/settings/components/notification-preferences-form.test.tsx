// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { getPutMyNotificationPreferencesMockHandler } from '@/lib/api/generated/endpoints/notify/notify.msw';
import type { PreferenceDTO } from '@/lib/api/generated/model';
import { problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { NotificationPreferencesForm, preferenceChange } from './notification-preferences-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const items: PreferenceDTO[] = [
  { category: 'security', channel: 'email', enabled: true },
  { category: 'security', channel: 'in_app', enabled: true },
  { category: 'event_updates', channel: 'email', enabled: true },
  { category: 'event_updates', channel: 'push', enabled: false },
  { category: 'event_updates', channel: 'web_push', enabled: false },
];

describe('preferenceChange', () => {
  it('yalnız değişen çift', () => {
    expect(preferenceChange(items[2]!, false)).toEqual([
      { category: 'event_updates', channel: 'email', enabled: false },
    ]);
    expect(preferenceChange(items[2]!, true)).toEqual([]);
  });
});

describe('NotificationPreferencesForm (kategori başına kart, WEB-111)', () => {
  it('kanal anahtarı hemen etkili: yalnız değişen çift gider, Go yanıtı benimsenir', async () => {
    const calls = recorder();
    server.use(
      getPutMyNotificationPreferencesMockHandler(async (info) => {
        await calls.record(info);
        return {
          items: items.map((p) =>
            p.category === 'event_updates' && p.channel === 'push' ? { ...p, enabled: true } : p,
          ),
        };
      }),
    );
    renderWithProviders(<NotificationPreferencesForm items={items} />);
    const events = screen.getByRole('group', { name: 'Etkinlik güncellemeleri' });
    const push = within(events).getByRole('switch', { name: 'Mobil bildirim' });
    expect(push.getAttribute('aria-checked')).toBe('false');
    await userEvent.setup().click(push);
    await waitFor(() => expect(push.getAttribute('aria-checked')).toBe('true'));
    expect(calls.bodies).toEqual([
      { items: [{ category: 'event_updates', channel: 'push', enabled: true }] },
    ]);
    expect(within(events).getByRole('switch', { name: 'Tarayıcı bildirimi' })).toBeTruthy();
  });

  it('güvenlik kartı her kanalda kilitli ve nedeni okunur (BE-205)', () => {
    renderWithProviders(<NotificationPreferencesForm items={items} />);
    const security = screen.getByRole('group', { name: 'Güvenlik' });
    const switches = within(security).getAllByRole('switch');
    expect(switches).toHaveLength(2);
    for (const s of switches) {
      expect((s as HTMLButtonElement).disabled).toBe(true);
      expect(s.getAttribute('aria-checked')).toBe('true');
      const reason = document.getElementById(s.getAttribute('aria-describedby')!);
      expect(reason?.textContent).toMatch(/her kanalda açık kalır/);
    }
  });

  it('Go kilidi yine de dönerse (422) iletisi kartta, anahtar eski konumunda', async () => {
    server.use(
      problem('put', '/api/v1/me/notification-preferences', {
        code: 'notify.security_preference_locked',
        status: 422,
      }),
    );
    renderWithProviders(<NotificationPreferencesForm items={items} />);
    const events = screen.getByRole('group', { name: 'Etkinlik güncellemeleri' });
    const email = within(events).getByRole('switch', { name: 'E-posta' });
    await userEvent.setup().click(email);
    expect((await within(events).findByRole('alert')).textContent).toContain(
      'Güvenlik bildirimleri kapatılamaz',
    );
    expect(email.getAttribute('aria-checked')).toBe('true');
  });
});
