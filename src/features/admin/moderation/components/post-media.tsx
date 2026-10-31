'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ExternalLink } from '@/features/public/components/external-link';
import type { DroppedMediaDTO, MediaDTO } from '@/lib/api/generated/model';
import { isDownloadUrl } from '@/lib/download';

/**
 * Moderatörün gördüğü gönderi görselleri (ön onay kuyruğu, şikâyet ayrıntısı): alternatif metin (yoksa sıra
 * numarası) + Go'nun ≤ 5 dk'lık imzalı adresi yeni sekmede; görsel sayfaya gömülmez. Adres yoksa (tarama bitmedi,
 * dosya sunulmuyor) yalnız metin. Düzenlemeyle gönderiden düşen görselde (`DroppedMediaDTO`, BE-158) düşme zamanı.
 */
export function PostMediaList({
  label,
  media,
}: {
  label: string;
  media: readonly (MediaDTO | DroppedMediaDTO)[];
}) {
  const t = useTranslations('admin.moderation.media');
  const format = useFormatter();
  return (
    <ul aria-label={label}>
      {media.map((m, i) => (
        <li key={m.file_id}>
          {m.alt_text || t('noAlt', { n: i + 1 })}
          {'dropped_at' in m ? (
            <>
              {' · '}
              {t('droppedAt')}{' '}
              <time dateTime={m.dropped_at}>
                {format.dateTime(new Date(m.dropped_at), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
            </>
          ) : null}
          {' · '}
          {m.url && isDownloadUrl(m.url) ? (
            <ExternalLink href={m.url}>{t('open', { n: i + 1 })}</ExternalLink>
          ) : (
            t('noUrl')
          )}
        </li>
      ))}
    </ul>
  );
}
