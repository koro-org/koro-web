import { getFormatter, getTranslations } from 'next-intl/server';

import { Badge } from '@/components/ui/badge';

import { formatImportedTime } from '../time';
import type { ImportedEventView } from '../view';

const EXTERNAL = 'font-medium text-primary underline underline-offset-2';

/**
 * "Otomatik toplandı · {source_host}" etiketi: Koro etkinliğinden ayırt edilen ilk satır (BE-210 Web notu). Go'nun
 * `label`'ı Türkçe sabittir; metin dile göre buradan (aynı anlam).
 */
export async function ImportedLabel({ host }: { host: string }) {
  const t = await getTranslations('importedEvents');
  return (
    <p className="m-0">
      <Badge variant="outline" className="max-w-full whitespace-normal break-all">
        {t('label', { host })}
      </Badge>
    </p>
  );
}

/** Zaman (Europe/Istanbul; `all_day` ise saat yok). `<time>` başlangıç anını taşır. */
export async function ImportedTime({ event }: { event: ImportedEventView }) {
  const format = await getFormatter();
  return <time dateTime={event.startsAt}>{formatImportedTime(format, event)}</time>;
}

/** "Kaynağa git": yeni sekme, `rel="nofollow noopener"` (arama motoru değeri aktarılmaz). Güvenli adres yoksa yok. */
export async function SourceLink({ event }: { event: ImportedEventView }) {
  if (!event.sourceUrl) return null;
  const t = await getTranslations('importedEvents');
  return (
    <a href={event.sourceUrl} target="_blank" rel="nofollow noopener" className={EXTERNAL}>
      {t('source')}
      <span className="sr-only"> {t('newTab', { host: event.sourceHost })}</span>
    </a>
  );
}
