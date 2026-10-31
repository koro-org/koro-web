import { getTranslations } from 'next-intl/server';

import { Stat, StatGrid } from '@/components/ui/stat';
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
import { STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import type { UniversityStats } from '@/lib/api/generated/model';

import { labelOr } from '../format';
import { Breakdown, StatsSection, statsText } from './parts';

/**
 * Üniversite paneli istatistikleri (WEB-049; BE-163 `getUniversityStats`, temsilci + kariyer merkezi + platform
 * yöneticisi). Öğrenci sayıları yalnız tahmin (k ≥ 10, kova; 10 altı grup Go'dan hiç gelmez, tek seferde tek kırılım),
 * bölüm adları public dizinden (`listDepartments`; bulunmayan "adı bilinmiyor"). Hassas kulüpler ve hassas kategorili
 * etkinlikler rakamlarda yok (Go). `links`: bekleyen kuyruklara bağlantı (temsilci ipucu; kariyer merkezinde yok).
 */
export async function UniversityStatsView({
  stats,
  departments,
  links,
}: {
  stats: UniversityStats;
  departments: ReadonlyMap<string, string>;
  links?: { clubClaims: string; offeringApprovals: string };
}) {
  const { t, num, estimate } = await statsText();
  const tDegrees = await getTranslations('profile.degreeLevels');
  const s = stats.students;
  const c = stats.clubs;
  const groups = (items: readonly { key: string; count: number }[], label: (k: string) => string) =>
    items.map((i) => ({
      key: i.key,
      label: label(i.key),
      value: t('estimate.atLeast', { count: i.count }),
    }));
  return (
    <>
      <StatsSection id="stats-students" title={t('university.students.title')}>
        <StatGrid>
          <Stat label={t('university.students.total')} value={estimate(s.total)} />
          <Stat label={t('university.students.newInRange')} value={estimate(s.new_in_range)} />
        </StatGrid>
        <Breakdown
          title={t('university.students.byDegree')}
          rows={groups(s.by_degree_level, (k) => labelOr(tDegrees, '', k))}
        />
        <Breakdown
          title={t('university.students.byClassYear')}
          rows={groups(s.by_class_year, (k) => t('university.students.classYear', { year: k }))}
        />
        <Breakdown
          title={t('university.students.byDepartment')}
          rows={groups(
            s.by_department,
            (k) => departments.get(k) ?? t('university.students.unknownDepartment'),
          )}
        />
        <p className="text-sm text-muted-foreground">{t('university.students.smallGroups')}</p>
      </StatsSection>
      <StatsSection id="stats-uni-clubs" title={t('university.clubs.title')}>
        <StatGrid className="lg:grid-cols-3">
          <Stat label={t('university.clubs.total')} value={num(c.total)} />
          <Stat label={t('university.clubs.claimed')} value={num(c.claimed)} />
          <Stat label={t('university.clubs.activeInRange')} value={num(c.active_in_range)} />
          <Stat label={t('university.clubs.eventsInRange')} value={num(c.events_in_range)} />
          <Stat label={t('university.clubs.participants')} value={estimate(c.participants)} />
        </StatGrid>
        {c.items.length > 0 ? (
          <Table>
            <TableCaption>{t('university.clubs.caption')}</TableCaption>
            <TableHead>
              <tr>
                <TableHeader scope="col">{t('university.clubs.club')}</TableHeader>
                <TableHeader scope="col">{t('university.clubs.events')}</TableHeader>
                <TableHeader scope="col">{t('university.clubs.participants')}</TableHeader>
              </tr>
            </TableHead>
            <TableBody>
              {c.items.map((item) => (
                <TableRow key={item.org_id}>
                  <TableRowHeader>{item.name}</TableRowHeader>
                  <TableCell label={t('university.clubs.events')} className="tabular-nums">
                    {num(item.events)}
                  </TableCell>
                  <TableCell label={t('university.clubs.participants')} className="tabular-nums">
                    {estimate(item.participants)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
        <p className="text-sm text-muted-foreground">{t('university.clubs.sensitiveNote')}</p>
      </StatsSection>
      <StatsSection id="stats-uni-pending" title={t('university.pending.title')}>
        <StatGrid>
          <Stat
            label={t('university.pending.clubClaims')}
            value={num(stats.pending.club_claims)}
            hint={
              links ? (
                <Link href={{ pathname: links.clubClaims, query: { [STATUS_PARAM]: 'pending' } }}>
                  {t('university.pending.open')}
                </Link>
              ) : undefined
            }
          />
          <Stat
            label={t('university.pending.offeringApprovals')}
            value={num(stats.pending.offering_approvals)}
            hint={
              links ? (
                <Link href={links.offeringApprovals}>{t('university.pending.open')}</Link>
              ) : undefined
            }
          />
        </StatGrid>
      </StatsSection>
    </>
  );
}
