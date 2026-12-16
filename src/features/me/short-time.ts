/**
 * Kısa göreli zaman (koro-design: "3 sa", "1 gün", "24 Kas"; WEB-111; saf, birim testli): bir saatten azsa dakika,
 * bir günden azsa saat, bir haftadan azsa gün, daha eskisi gün + kısa ay. Metin çağıranın çevirisiyle.
 */
export type ShortTime =
  | { unit: 'now' }
  | { unit: 'minutes' | 'hours' | 'days'; count: number }
  | { unit: 'date'; date: Date };

export function shortTime(iso: string, now: Date): ShortTime {
  const at = new Date(iso);
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 1) return { unit: 'now' };
  if (minutes < 60) return { unit: 'minutes', count: minutes };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { unit: 'hours', count: hours };
  const days = Math.floor(hours / 24);
  if (days < 7) return { unit: 'days', count: days };
  return { unit: 'date', date: at };
}
