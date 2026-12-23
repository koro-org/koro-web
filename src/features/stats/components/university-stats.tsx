import { getTranslations } from 'next-intl/server';

import { Badge } from '@/components/ui/badge';
import { Notice } from '@/components/ui/notice';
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

/** Bekleyen işler rapor döneminden bağımsızdır. Okunamayan sayaç sıfır değildir. */
export async function UniversityPending({
  pending,
  links,
}: {
  pending?: UniversityStats['pending'];
  links?: { clubClaims: string; offeringApprovals: string };
}) {
  if (!pending && !links) return null;
  const { t, num } = await statsText();
  const empty = pending?.club_claims === 0 && pending.offering_approvals === 0;
  const queues = [
    {
      label: t('university.pending.offeringApprovals'),
      count: pending?.offering_approvals,
      href: links?.offeringApprovals,
    },
    {
      label: t('university.pending.clubClaims'),
      count: pending?.club_claims,
      href: links
        ? { pathname: links.clubClaims, query: { [STATUS_PARAM]: 'pending' } }
        : undefined,
    },
  ];
  return (
    <StatsSection id="stats-uni-pending" title={t('university.pending.title')}>
      {empty ? (
        <p>{links ? t('university.pending.empty') : t('university.pending.none')}</p>
      ) : (
        <ul className="m-0 list-none divide-y p-0">
          {queues.map(({ label, count, href }) => {
            const content = (
              <>
                <span>{label}</span>{' '}
                {count !== undefined ? (
                  <Badge variant={count > 0 ? 'default' : 'secondary'}>{num(count)}</Badge>
                ) : null}
              </>
            );
            const row = 'flex min-h-11 items-center gap-3 py-2';
            return (
              <li key={label}>
                {href ? (
                  <Link href={href} className={`${row} font-semibold`}>
                    {content}
                  </Link>
                ) : (
                  <div className={row}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </StatsSection>
  );
}

/**
 * Üniversite paneli istatistikleri (WEB-049; BE-163 `getUniversityStats`, temsilci + kariyer merkezi + platform
 * yöneticisi). Öğrenci sayıları yalnız tahmin (k ≥ 10, kova; 10 altı grup Go'dan hiç gelmez, tek seferde tek kırılım),
 * bölüm adları public dizinden (`listDepartments`; bulunmayan "adı bilinmiyor"). Hassas kulüpler ve hassas kategorili
 * etkinlikler rakamlarda yok (Go). Üniversite toplamları kulüp seçimiyle değişmez.
 * Fakülte kırılımı (WEB-085, BE-190 `by_faculty`; adlar `getUniversity` fakültelerinden). Fakülte/bölüm süzgeci
 * öğrenci kartını, kulüp süzgeci kulüp kartını daraltır (`filtered`): kartta not, eşik altı ve boş kırılım "yeterli
 * veri yok" (10'dan küçük grup Go'dan gelmez, sayı uydurulmaz). Dönem sayıları (`new_in_range`, `participants`) alt
 * sınırdır; sayı yoksa "20’den az" (`periodEstimate`, BE-326).
 */
export async function UniversityStatsView({
  stats,
  departments,
  faculties = new Map(),
  clubName,
  filtered = { students: false, clubs: false },
}: {
  stats: UniversityStats;
  departments: ReadonlyMap<string, string>;
  faculties?: ReadonlyMap<string, string>;
  clubName?: string;
  filtered?: { students: boolean; clubs: boolean };
}) {
  const { t, num, estimate, periodEstimate, day } = await statsText();
  const notEnough = (on: boolean) => (on ? t('filters.notEnoughGroups') : undefined);
  const tDegrees = await getTranslations('profile.degreeLevels');
  const s = stats.students;
  const c = stats.clubs;
  const scope = filtered.clubs
    ? (clubName ?? t('university.clubs.selected'))
    : t('university.clubs.all');
  const groups = (items: readonly { key: string; count: number }[], label: (k: string) => string) =>
    items.map((i) => ({
      key: i.key,
      label: label(i.key),
      value: t('estimate.atLeast', { count: i.count }),
    }));
  return (
    <>
      <StatsSection id="stats-students" title={t('university.students.title')}>
        {filtered.students ? (
          <Notice role="note" className="mb-3">
            {t('filters.filteredCard')}
          </Notice>
        ) : null}
        <StatGrid>
          <Stat
            label={t('university.students.total')}
            value={estimate(s.total, filtered.students)}
          />
          <Stat
            label={t('university.students.newInRange')}
            value={periodEstimate(s.new_in_range, filtered.students)}
          />
        </StatGrid>
        <Breakdown
          title={t('university.students.byDegree')}
          rows={groups(s.by_degree_level, (k) => labelOr(tDegrees, '', k))}
          empty={notEnough(filtered.students)}
        />
        <Breakdown
          title={t('university.students.byClassYear')}
          rows={groups(s.by_class_year, (k) => t('university.students.classYear', { year: k }))}
          empty={notEnough(filtered.students)}
        />
        <Breakdown
          title={t('university.students.byFaculty')}
          rows={groups(
            s.by_faculty,
            (k) => faculties.get(k) ?? t('university.students.unknownFaculty'),
          )}
          empty={notEnough(filtered.students)}
        />
        <Breakdown
          title={t('university.students.byDepartment')}
          rows={groups(
            s.by_department,
            (k) => departments.get(k) ?? t('university.students.unknownDepartment'),
          )}
          empty={notEnough(filtered.students)}
        />
        <p className="text-sm text-muted-foreground">{t('university.students.smallGroups')}</p>
      </StatsSection>
      <StatsSection id="stats-uni-clubs" title={t('university.clubs.title')}>
        <h3>{t('university.clubs.overall')}</h3>
        <StatGrid className="sm:grid-cols-2 lg:grid-cols-2">
          <Stat label={t('university.clubs.total')} value={num(c.total)} />
          <Stat label={t('university.clubs.claimed')} value={num(c.claimed)} />
        </StatGrid>
        <h3 className="[overflow-wrap:anywhere]">
          {t('university.clubs.period', {
            scope,
            from: day(stats.range.from),
            to: day(stats.range.to),
          })}
        </h3>
        <StatGrid className="lg:grid-cols-3">
          <Stat label={t('university.clubs.activeInRange')} value={num(c.active_in_range)} />
          <Stat label={t('university.clubs.eventsInRange')} value={num(c.events_in_range)} />
          {c.events_in_range > 0 ? (
            <Stat
              label={t('university.clubs.participants')}
              value={periodEstimate(c.participants, filtered.clubs)}
            />
          ) : null}
        </StatGrid>
        {c.items.length > 0 ? (
          <Table>
            <TableCaption>{t('university.clubs.caption')}</TableCaption>
            <TableHead>
              <tr>
                <TableHeader scope="col">{t('university.clubs.club')}</TableHeader>
                <TableHeader scope="col" className="text-end">
                  {t('university.clubs.events')}
                </TableHeader>
                <TableHeader scope="col" className="text-end">
                  {t('university.clubs.participants')}
                </TableHeader>
              </tr>
            </TableHead>
            <TableBody>
              {c.items.map((item) => (
                <TableRow key={item.org_id}>
                  <TableRowHeader>{item.name}</TableRowHeader>
                  <TableCell
                    label={t('university.clubs.events')}
                    className="tabular-nums md:text-end"
                  >
                    {num(item.events)}
                  </TableCell>
                  <TableCell
                    label={t('university.clubs.participants')}
                    className="tabular-nums md:text-end"
                  >
                    {periodEstimate(item.participants, filtered.clubs)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : c.events_in_range === 0 ? (
          <p className="text-muted-foreground">{t('university.clubs.noEvents')}</p>
        ) : null}
        <p className="text-sm text-muted-foreground">{t('university.clubs.sensitiveNote')}</p>
      </StatsSection>
    </>
  );
}
