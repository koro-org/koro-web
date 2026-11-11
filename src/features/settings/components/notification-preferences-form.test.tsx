// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { getPutMyNotificationPreferencesMockHandler } from '@/lib/api/generated/endpoints/notify/notify.msw';
import type { PreferenceDTO } from '@/lib/api/generated/model';
import { problem, recorder, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';

import { changedPreferences, NotificationPreferencesForm } from './notification-preferences-form';

vi.mock('@/i18n/navigation', async () => (await import('@/test/navigation-mock')).navigationMock);

const items: PreferenceDTO[] = [
  { category: 'security', channel: 'email', enabled: true },
  { category: 'security', channel: 'in_app', enabled: true },
  { category: 'event_updates', channel: 'email', enabled: true },
  { category: 'event_updates', channel: 'push', enabled: false },
  { category: 'event_updates', channel: 'web_push', enabled: false },
];

describe('changedPreferences', () => {
  it('yalnız değişen çiftler', () => {
    expect(
      changedPreferences(items, {
        security: { email: true, in_app: true },
        event_updates: { email: false, push: false },
      }),
    ).toEqual([{ category: 'event_updates', channel: 'email', enabled: false }]);
  });
});

describe('NotificationPreferencesForm', () => {
  it('kategori başına kanal kutuları; yalnız değişen çift gönderilir', async () => {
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
    const user = userEvent.setup();
    const events = screen.getByRole('group', { name: 'Etkinlik güncellemeleri' });
    await user.click(within(events).getByRole('checkbox', { name: 'Mobil bildirim' }));
    await user.click(screen.getByRole('button', { name: 'Tercihleri kaydet' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Kaydedildi.'));
    expect(calls.bodies).toEqual([
      { items: [{ category: 'event_updates', channel: 'push', enabled: true }] },
    ]);
  });

  it('push = mobil, web_push = tarayıcı kanalı (BE-173)', () => {
    renderWithProviders(<NotificationPreferencesForm items={items} />);
    const events = screen.getByRole('group', { name: 'Etkinlik güncellemeleri' });
    for (const name of ['E-posta', 'Mobil bildirim', 'Tarayıcı bildirimi']) {
      expect(within(events).getByRole('checkbox', { name })).toBeTruthy();
    }
  });

  it('değişiklik yoksa istek gitmez', async () => {
    renderWithProviders(<NotificationPreferencesForm items={items} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tercihleri kaydet' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Değiştirilmiş bir tercih yok',
    );
  });

  it('güvenlik satırı her kanalda kilitli ve nedeni grupta (BE-205); diğer kategoriler gönderilir', async () => {
    const calls = recorder();
    server.use(
      getPutMyNotificationPreferencesMockHandler(async (info) => {
        await calls.record(info);
        return { items };
      }),
    );
    const locked: PreferenceDTO[] = [
      ...(['email', 'push', 'in_app', 'web_push'] as const).map((channel) => ({
        category: 'security' as const,
        channel,
        enabled: true,
      })),
      { category: 'event_updates', channel: 'email', enabled: true },
    ];
    renderWithProviders(<NotificationPreferencesForm items={locked} />);
    const user = userEvent.setup();
    const security = screen.getByRole('group', { name: 'Güvenlik' });
    const boxes = within(security).getAllByRole('checkbox');
    expect(boxes).toHaveLength(4);
    for (const box of boxes) {
      expect((box as HTMLInputElement).disabled).toBe(true);
      expect((box as HTMLInputElement).checked).toBe(true);
    }
    expect(security.getAttribute('aria-describedby')).toBeTruthy();
    expect(within(security).getByText(/her kanalda açık kalır/)).toBeTruthy();
    await user.click(boxes[0]!);
    expect((boxes[0] as HTMLInputElement).checked).toBe(true);
    const events = screen.getByRole('group', { name: 'Etkinlik güncellemeleri' });
    expect(
      (within(events).getByRole('checkbox', { name: 'E-posta' }) as HTMLInputElement).disabled,
    ).toBe(false);
    await user.click(within(events).getByRole('checkbox', { name: 'E-posta' }));
    await user.click(screen.getByRole('button', { name: 'Tercihleri kaydet' }));
    await waitFor(() => expect(calls.bodies).toHaveLength(1));
    expect(calls.bodies).toEqual([
      { items: [{ category: 'event_updates', channel: 'email', enabled: false }] },
    ]);
  });

  it('Go kilidi yine de dönerse (422) iletisi gösterilir', async () => {
    server.use(
      problem('put', '/api/v1/me/notification-preferences', {
        code: 'notify.security_preference_locked',
        status: 422,
      }),
    );
    renderWithProviders(<NotificationPreferencesForm items={items} />);
    const user = userEvent.setup();
    const events = screen.getByRole('group', { name: 'Etkinlik güncellemeleri' });
    await user.click(within(events).getByRole('checkbox', { name: 'E-posta' }));
    await user.click(screen.getByRole('button', { name: 'Tercihleri kaydet' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Güvenlik bildirimleri kapatılamaz',
    );
  });
});
