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
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import type { CompanyStats } from '@/lib/api/generated/model';

import { labelOr } from '../format';
import { Breakdown, StatsSection, statsText } from './parts';

/**
 * Şirket paneli istatistikleri (WEB-049; BE-163 `getCompanyStats`). Şirketin kendi sayıları (gönderi, beğeni,
 * iletişim talepleri, paket) tam; başkasına ait kişi sayıları (segment kitleleri, dağıtım erişimi) yalnız Go'nun
 * yayımlanmış tahmini ("< 10" / "N+"). Ek kırılım (üniversite/bölüm/sınıf) segment ekranının sayımında.
 */
export async function CompanyStatsView({ stats, ctx }: { stats: CompanyStats; ctx: OrgContext }) {
  const { t, format, num, rate, estimate } = await statsText();
  const [tDispatch, tContacts, tFeatures] = await Promise.all([
    getTranslations('outreach.statuses'),
    getTranslations('contactRequests.statuses'),
    getTranslations('entitlements.features'),
  ]);
  const a = stats.audience;
  const p = stats.posts;
  const d = stats.dispatches;
  const c = stats.contact_requests;
  return (
    <>
      <StatsSection id="stats-audience" title={t('company.audience.title')}>
        <StatGrid>
          <Stat label={t('company.audience.activeSegments')} value={num(a.active_segments)} />
        </StatGrid>
        {a.segments.length > 0 ? (
          <Table>
            <TableCaption>{t('company.audience.caption')}</TableCaption>
            <TableHead>
              <tr>
                <TableHeader scope="col">{t('company.audience.segment')}</TableHeader>
                <TableHeader scope="col">{t('company.audience.estimate')}</TableHeader>
                <TableHeader scope="col">{t('company.audience.countedAt')}</TableHeader>
              </tr>
            </TableHead>
            <TableBody>
              {a.segments.map((s) => (
                <TableRow key={s.segment_id}>
                  <TableRowHeader>
                    <Link href={ctx.paths.segment(s.segment_id)}>{s.name}</Link>
                  </TableRowHeader>
                  <TableCell label={t('company.audience.estimate')} className="tabular-nums">
                    {estimate(s.estimate)}
                  </TableCell>
                  <TableCell label={t('company.audience.countedAt')}>
                    {s.counted_at
                      ? format.dateTime(new Date(s.counted_at), { dateStyle: 'medium' })
                      : t('none')}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : null}
        <p className="text-sm text-muted-foreground">{t('estimate.note')}</p>
        <p>
          <Link href={ctx.paths.segments}>{t('company.audience.segmentsLink')}</Link>
        </p>
      </StatsSection>
      <StatsSection id="stats-posts" title={t('company.posts.title')}>
        <StatGrid>
          <Stat label={t('company.posts.published')} value={num(p.published)} />
          <Stat label={t('company.posts.targeted')} value={num(p.targeted)} />
          <Stat label={t('company.posts.likes')} value={num(p.likes)} />
          <Stat label={t('company.posts.saves')} value={num(p.saves)} />
        </StatGrid>
      </StatsSection>
      <StatsSection id="stats-dispatches" title={t('company.dispatches.title')}>
        <StatGrid className="lg:grid-cols-3">
          <Stat label={t('company.dispatches.count')} value={num(d.count)} />
          <Stat label={t('company.dispatches.eligible')} value={estimate(d.eligible)} />
          <Stat label={t('company.dispatches.sent')} value={estimate(d.sent)} />
        </StatGrid>
        <Breakdown
          title={t('company.dispatches.byStatus')}
          rows={d.by_status.map((s) => ({
            key: s.key,
            label: labelOr(tDispatch, '', s.key),
            value: num(s.count),
          }))}
        />
      </StatsSection>
      <StatsSection id="stats-contacts" title={t('company.contacts.title')}>
        <StatGrid>
          <Stat label={t('company.contacts.sent')} value={num(c.sent)} />
          <Stat
            label={t('company.contacts.acceptanceRate')}
            value={rate(c.acceptance_rate)}
            hint={t('company.contacts.rateHint')}
          />
        </StatGrid>
        <Breakdown
          title={t('company.contacts.byStatus')}
          rows={c.by_status.map((s) => ({
            key: s.key,
            label: labelOr(tContacts, '', s.key),
            value: num(s.count),
          }))}
        />
      </StatsSection>
      <StatsSection id="stats-package" title={t('company.package.title')}>
        {stats.package.length > 0 ? (
          <Table>
            <TableCaption>{t('company.package.caption')}</TableCaption>
            <TableHead>
              <tr>
                <TableHeader scope="col">{t('company.package.feature')}</TableHeader>
                <TableHeader scope="col">{t('company.package.total')}</TableHeader>
                <TableHeader scope="col">{t('company.package.used')}</TableHeader>
                <TableHeader scope="col">{t('company.package.remaining')}</TableHeader>
              </tr>
            </TableHead>
            <TableBody>
              {stats.package.map((f) => (
                <TableRow key={f.feature}>
                  <TableRowHeader>
                    {labelOr(tFeatures, '', f.feature)}
                    {f.access_until ? (
                      <span className="block text-sm font-normal text-muted-foreground">
                        {t('company.package.accessUntil', {
                          date: format.dateTime(new Date(f.access_until), { dateStyle: 'medium' }),
                        })}
                      </span>
                    ) : null}
                  </TableRowHeader>
                  <TableCell label={t('company.package.total')} className="tabular-nums">
                    {num(f.total)}
                  </TableCell>
                  <TableCell label={t('company.package.used')} className="tabular-nums">
                    {num(f.used)}
                  </TableCell>
                  <TableCell label={t('company.package.remaining')} className="tabular-nums">
                    {num(f.remaining)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-muted-foreground">{t('company.package.empty')}</p>
        )}
        <p>
          <Link href={ctx.paths.company.entitlements}>{t('company.package.link')}</Link>
        </p>
      </StatsSection>
    </>
  );
}
