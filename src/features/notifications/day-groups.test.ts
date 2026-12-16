import { describe, expect, it } from 'vitest';

import type { NotificationDTO } from '@/lib/api/generated/model';

import { notificationDays, notificationIcon } from './day-groups';

const TZ = 'Europe/Istanbul';
const n = (id: string, created_at: string): NotificationDTO => ({
  notification_id: id,
  kind: 'events.registration_confirmed',
  title: id,
  created_at,
});

describe('bildirim gün başlıkları (WEB-111)', () => {
  it('Türkiye saatine göre bugün, dün ve daha eski; sıra korunur', () => {
    const now = new Date('2026-12-16T09:00:00Z'); // 12:00 İstanbul
    const days = notificationDays(
      [
        n('a', '2026-12-16T08:00:00Z'),
        n('b', '2026-12-15T22:30:00Z'), // 16 Aralık 01:30 İstanbul → bugün
        n('c', '2026-12-15T10:00:00Z'),
        n('d', '2026-11-24T10:00:00Z'),
      ],
      now,
      TZ,
    );
    expect(days.map((d) => [d.key, d.relative, d.items.map((i) => i.title)])).toEqual([
      ['2026-12-16', 0, ['a', 'b']],
      ['2026-12-15', 1, ['c']],
      ['2026-11-24', 22, ['d']],
    ]);
  });

  it('boş liste gün üretmez', () => {
    expect(notificationDays([], new Date(), TZ)).toEqual([]);
  });

  it('simge türden: mesaj, güvenlik, zil', () => {
    expect(notificationIcon('messaging.contact_request_received')).toBe('message');
    expect(notificationIcon('identity.security_new_device')).toBe('security');
    expect(notificationIcon('events.registration_confirmed')).toBe('bell');
  });
});
