'use client';

import { useTranslations } from 'next-intl';

import { getTalentDistribution } from '@/lib/api/generated/endpoints/talent/talent';
import type { TalentDistributionDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';

import { TalentRead } from './talent-read';

/**
 * Bant dağılımı (`getTalentDistribution`; yalnız talent denetçisi, gerekçeli, denetlenir): bant 0..3 başına kullanıcı
 * sayısı; nötrlenmiş kullanıcılar hariç; **10'dan küçük sayı gösterilmez** (Go `null` + `below_threshold`; k ≥ 10).
 * İsteğe bağlı üniversite süzgeci (kohort eşiğinin altındaki üniversite genel kohorttadır). Sonuç yalnız bellekte.
 */
export function TalentDistribution({
  universities,
}: {
  universities: readonly { value: string; label: string }[];
}) {
  const t = useTranslations('admin.talent.distribution');
  return (
    <TalentRead<TalentDistributionDTO>
      id="admin-talent-distribution"
      title={t('title')}
      intro={t('intro')}
      submitLabel={t('submit')}
      universities={universities}
      read={async (input, headers) =>
        okData(
          await getTalentDistribution(
            input.universityId ? { university_id: input.universityId } : {},
            { headers },
          ),
        )
      }
    >
      {(d) => (
        <table>
          <caption>{d.university_id ? t('captionUniversity') : t('captionAll')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('band')}</th>
              <th scope="col">{t('count')}</th>
            </tr>
          </thead>
          <tbody>
            {d.buckets.map((b) => (
              <tr key={b.band}>
                <th scope="row">{b.band}</th>
                <td>{b.count === null || b.below_threshold ? t('belowThreshold') : b.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </TalentRead>
  );
}
