import { useFormatter } from 'next-intl';

/** Zaman damgası (`<time>`, orta tarih + kısa saat; arayüz dilinde, Türkiye saati). */
export function DateTime({ iso, date = false }: { iso: string; date?: boolean }) {
  const format = useFormatter();
  return (
    <time dateTime={iso}>
      {format.dateTime(
        new Date(iso),
        date ? { dateStyle: 'medium' } : { dateStyle: 'medium', timeStyle: 'short' },
      )}
    </time>
  );
}
