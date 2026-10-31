import { getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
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
    <SectionCard aria-labelledby="post-stats-title">
      <h2 id="post-stats-title">{t('title')}</h2>
      <DescriptionList>
        <dt>{t('likes')}</dt>
        <dd>{stats.like_count}</dd>
        <dt>{t('saves')}</dt>
        <dd>{stats.save_count}</dd>
        {stats.dispatch ? (
          <>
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
          </>
        ) : null}
      </DescriptionList>
    </SectionCard>
  );
}
