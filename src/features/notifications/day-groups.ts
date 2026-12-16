import type { NotificationDTO } from '@/lib/api/generated/model';

import { isSecurityNotification } from './kind';

/**
 * Bildirim listesinin gün başlıkları (koro-design B19, WEB-111; saf, birim testli). Gün, verilen saat diliminde
 * (uygulamanınki: Europe/Istanbul) takvim günüdür; liste Go'nun sırasıyla (en yeni önce) kalır, aynı günün bildirimleri
 * tek grupta toplanır. `relative`: bugün 0, dün 1, daha eski 2+ (başlık ve zaman biçimini seçer).
 */
export type NotificationDay = {
  key: string;
  date: Date;
  relative: number;
  items: NotificationDTO[];
};

function dayKey(date: Date, timeZone: string): string {
  // en-CA: YYYY-MM-DD; yalnız anahtar, görünmez.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

const DAY_MS = 86_400_000;

function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((Date.parse(toKey) - Date.parse(fromKey)) / DAY_MS);
}

export function notificationDays(
  items: readonly NotificationDTO[],
  now: Date,
  timeZone: string,
): NotificationDay[] {
  const today = dayKey(now, timeZone);
  const days: NotificationDay[] = [];
  for (const item of items) {
    const date = new Date(item.created_at);
    const key = dayKey(date, timeZone);
    const last = days.at(-1);
    if (last?.key === key) {
      last.items.push(item);
      continue;
    }
    const existing = days.find((day) => day.key === key);
    if (existing) {
      existing.items.push(item);
      continue;
    }
    days.push({ key, date, relative: Math.max(0, daysBetween(key, today)), items: [item] });
  }
  return days;
}

/** Satırın simgesi: iletişim talebi ve konuşma mesaj balonu, hesap güvenliği kilit, gerisi zil. */
export function notificationIcon(kind: string): 'message' | 'security' | 'bell' {
  if (isSecurityNotification(kind)) return 'security';
  if (kind.startsWith('messaging.')) return 'message';
  return 'bell';
}
