import { getTranslations } from 'next-intl/server';

import { DescriptionList } from '@/components/ui/description-list';
import { EstimateText } from '@/features/outreach/components/estimate-text';
import { dispatchCount } from '@/features/outreach/estimate';
import type { StatsDTO } from '@/lib/api/generated/model';

/**
 * Gönderi sayıları (`getPostStats`; WEB-011): yalnız beğeni ve kaydetme sayısı (kimin beğendiği/kaydettiği hiç yok);
 * bildirimi olan hedefli gönderide dağıtımın yayımlanmış tahminleri (10'un altında ya da dağıtım koşmadan sayı yok).
 */
export async function PostStats({ stats }: { stats: StatsDTO }) {
  const t = await getTranslations('postsManage.stats');
  return (
    <>
      <span className="text-muted-foreground">
        {t('summary', { likes: stats.like_count, saves: stats.save_count })}
      </span>
      {stats.dispatch ? (
        <details className="basis-full">
          <summary className="cursor-pointer py-2 font-medium">{t('title')}</summary>
          <DescriptionList>
            <dt>{t('eligible')}</dt>
            <dd>
              <EstimateText estimate={dispatchCount(stats.dispatch.eligible_count)} />
            </dd>
            <dt>{t('consented')}</dt>
            <dd>
              <EstimateText estimate={dispatchCount(stats.dispatch.consented_count)} />
            </dd>
            <dt>{t('sent')}</dt>
            <dd>
              <EstimateText estimate={dispatchCount(stats.dispatch.sent_count)} />
            </dd>
          </DescriptionList>
        </details>
      ) : null}
    </>
  );
}
