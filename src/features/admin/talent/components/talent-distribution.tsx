'use client';

import { useTranslations } from 'next-intl';

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from '@/components/ui/table';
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
        <Table>
          <TableCaption>{d.university_id ? t('captionUniversity') : t('captionAll')}</TableCaption>
          <TableHead>
            <tr>
              <TableHeader>{t('band')}</TableHeader>
              <TableHeader className="md:text-end">{t('count')}</TableHeader>
            </tr>
          </TableHead>
          <TableBody>
            {d.buckets.map((b) => (
              <TableRow key={b.band}>
                <TableRowHeader>{b.band}</TableRowHeader>
                <TableCell label={t('count')} className="tabular-nums md:text-end">
                  {b.count === null || b.below_threshold ? t('belowThreshold') : b.count}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </TalentRead>
  );
}
