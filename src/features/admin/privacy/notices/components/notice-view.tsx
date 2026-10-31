import { useTranslations } from 'next-intl';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { DescriptionList } from '@/components/ui/description-list';
import type { NoticeDTO } from '@/lib/api/generated/model';

import { DateTime } from '../../../components/date-time';
import { noticeParagraphs } from '../model';

/** Metin sürümünün künyesi (tür, amaç, kitle, dil, sürüm, durum, yayın/emeklilik zamanı, özet). Kişi verisi yok. */
export function NoticeFacts({ notice }: { notice: NoticeDTO }) {
  const t = useTranslations('admin.privacy.notices');
  return (
    <DescriptionList>
      <dt>{t('kind')}</dt>
      <dd>{t(`kinds.${notice.kind}`)}</dd>
      {notice.purpose_code ? (
        <>
          <dt>{t('purpose')}</dt>
          <dd>
            <code>{notice.purpose_code}</code>
          </dd>
        </>
      ) : null}
      <dt>{t('audience')}</dt>
      <dd>{t(`audiences.${notice.audience}`)}</dd>
      <dt>{t('locale')}</dt>
      <dd>{t(`locales.${notice.locale}`)}</dd>
      <dt>{t('version')}</dt>
      <dd>{notice.version}</dd>
      <dt>{t('status')}</dt>
      <dd>
        <Badge variant={statusBadgeVariant(notice.status)}>{t(`statuses.${notice.status}`)}</Badge>
      </dd>
      {notice.published_at ? (
        <>
          <dt>{t('publishedAt')}</dt>
          <dd>
            <DateTime iso={notice.published_at} />
          </dd>
        </>
      ) : null}
      {notice.retired_at ? (
        <>
          <dt>{t('retiredAt')}</dt>
          <dd>
            <DateTime iso={notice.retired_at} />
          </dd>
        </>
      ) : null}
      <dt>{t('digest')}</dt>
      <dd>
        <code>{notice.body_sha256}</code>
      </dd>
    </DescriptionList>
  );
}

/** Metnin kendisi: `body_md` olduğu gibi, düz paragraflar (Markdown işlenmez); dili metnin dili. */
export function NoticeBody({ notice }: { notice: NoticeDTO }) {
  return (
    <div lang={notice.locale}>
      {noticeParagraphs(notice.body_md).map((paragraph, i) => (
        <p key={i}>{paragraph}</p>
      ))}
    </div>
  );
}
