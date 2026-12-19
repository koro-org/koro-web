import { eventPath } from '@/features/public/paths';

/** Yalnız kayıt düğmesinden gelen dönüşte form açılır. Kulüp takibi aynı etkinliğe işaretsiz döner. */
export const REGISTRATION_HASH = '#kayit';

export function registrationPath(eventId: string, slug = ''): string {
  return eventPath(eventId, slug) + REGISTRATION_HASH;
}
