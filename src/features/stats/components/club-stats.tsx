import { getTranslations } from 'next-intl/server';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { LinkRow } from '@/components/ui/link-row';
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
import { attendanceOf, usedCheckin } from '@/features/club/home/model';
import { EVENT_PARAM, STATUS_PARAM } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import type { ClubStats } from '@/lib/api/generated/model';

import { labelOr } from '../format';
import { Breakdown, StatsSection, statsText } from './parts';

/**
 * Kulüp paneli istatistikleri (WEB-049; BE-163 `getClubStats`, kulüp yöneticisi + platform yöneticisi). Kulübün kendi
 * üye/kayıt sayıları tamdır (k ≥ 10 yok); ay ay katılım/ayrılış tablosu, etkinlik tablosu (yapılmamış etkinlikte oran
 * yok; girişte bilet okutulmadıysa oranın yerinde bu yazar, BE-291), sponsorluk siparişlerinin durum dağılımı (tutar
 * yok). Etkinlik seçimi (WEB-085, BE-190 `event_id`, `eventId`) yalnız etkinlik kartını o etkinliğe daraltır (tarihten
 * bağımsız); üyeler ve sponsorluk dönemin sayılarıdır.
 */
export async function ClubStatsView({
  stats,
  ctx,
  eventId,
}: {
  stats: ClubStats;
  ctx: OrgContext;
  eventId?: string;
}) {
  const { t, format, num, rate } = await statsText();
  const [tOrders, tEvents] = await Promise.all([
    getTranslations('sales.orderStatuses'),
    getTranslations('eventsManage.statuses'),
  ]);
  const m = stats.members;
  const e = stats.events;
  const attendance = attendanceOf(e);
  // Go `YYYY-MM` verir; biçim dışı değer olduğu gibi gösterilir (geçersiz tarih sayfayı düşürmesin).
  const month = (ym: string) =>
    /^\d{4}-\d{2}$/.test(ym)
      ? format.dateTime(new Date(`${ym}-15T12:00:00Z`), {
          month: 'long',
          year: 'numeric',
          timeZone: 'Europe/Istanbul',
        })
      : ym;
  return (
    <>
      <StatsSection id="stats-members" title={t('club.members.title')}>
        <StatGrid>
          <Stat label={t('club.members.active')} value={num(m.active)} />
          <Stat
            label={t('club.members.pending')}
            value={num(m.pending_requests)}
            hint={
              <Link href={{ pathname: ctx.paths.members, query: { [STATUS_PARAM]: 'pending' } }}>
                {t('club.members.pendingLink')}
              </Link>
            }
          />
          <Stat label={t('club.members.joined')} value={num(m.joined_in_range)} />
          <Stat label={t('club.members.left')} value={num(m.left_in_range)} />
          <Stat
            label={t('club.members.net')}
            value={format.number(m.net_growth, { signDisplay: 'exceptZero' })}
          />
        </StatGrid>
        {m.monthly.length > 0 ? (
          // Ay ay döküm isteyene açılır (WEB-177, `kulup-panel`): panelin ilk ekranını uzatmasın.
          <details>
            <summary className="cursor-pointer py-3 font-medium">
              {t('club.members.monthlyToggle')}
            </summary>
            <Table>
              <TableCaption>{t('club.members.monthly')}</TableCaption>
              <TableHead>
                <tr>
                  <TableHeader scope="col">{t('club.members.month')}</TableHeader>
                  <TableHeader scope="col" className="text-end">
                    {t('club.members.joined')}
                  </TableHeader>
                  <TableHeader scope="col" className="text-end">
                    {t('club.members.left')}
                  </TableHeader>
                </tr>
              </TableHead>
              <TableBody>
                {m.monthly.map((row) => (
                  <TableRow key={row.month}>
                    <TableRowHeader>{month(row.month)}</TableRowHeader>
                    <TableCell
                      label={t('club.members.joined')}
                      className="tabular-nums md:text-end"
                    >
                      {num(row.joined)}
                    </TableCell>
                    <TableCell label={t('club.members.left')} className="tabular-nums md:text-end">
                      {num(row.left)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </details>
        ) : null}
      </StatsSection>
      <StatsSection id="stats-club-events" title={t('club.events.title')}>
        {eventId ? (
          <Notice role="note" className="mb-3">
            {t('club.events.filtered', {
              title: e.items.find((i) => i.event_id === eventId)?.title ?? t('club.events.chosen'),
            })}
          </Notice>
        ) : null}
        <StatGrid className="lg:grid-cols-3">
          <Stat label={t('club.events.count')} value={num(e.count)} />
          <Stat label={t('club.events.cancelled')} value={num(e.cancelled)} />
          <Stat label={t('events.registered')} value={num(e.registered)} />
          <Stat label={t('events.checkedIn')} value={num(e.checked_in)} />
          <Stat label={t('events.noShow')} value={num(e.no_show)} />
          <Stat
            label={t('events.attendanceRate')}
            value={rate(e.attendance_rate)}
            hint={
              attendance && attendance.registered > 0
                ? t(
                    attendance.registered < e.registered
                      ? 'club.events.cameScanned'
                      : 'club.events.came',
                    attendance,
                  )
                : attendance && e.registered > 0
                  ? t('club.events.notScanned')
                  : undefined
            }
          />
        </StatGrid>
        {e.partial ? (
          <Notice role="status" className="mb-2">
            {t('club.events.partial')}
          </Notice>
        ) : null}
        {e.items.length > 0 ? (
          <Table>
            <TableCaption>{t('club.events.listCaption')}</TableCaption>
            <TableHead>
              <tr>
                <TableHeader scope="col">{t('club.events.event')}</TableHeader>
                <TableHeader scope="col" className="text-end">
                  {t('events.registered')}
                </TableHeader>
                <TableHeader scope="col" className="text-end">
                  {t('events.checkedIn')}
                </TableHeader>
                <TableHeader scope="col" className="text-end">
                  {t('events.noShow')}
                </TableHeader>
                <TableHeader scope="col" className="text-end">
                  {t('events.attendanceRate')}
                </TableHeader>
              </tr>
            </TableHead>
            <TableBody>
              {e.items.map((item) => (
                <TableRow key={item.event_id}>
                  <TableRowHeader>
                    <Link href={ctx.paths.event(item.event_id).home}>{item.title}</Link>
                    <span className="block text-sm font-normal text-muted-foreground">
                      {format.dateTime(new Date(item.starts_at), { dateStyle: 'medium' })}{' '}
                      {item.status === 'published' ? null : (
                        <Badge variant={statusBadgeVariant(item.status)}>
                          {labelOr(tEvents, '', item.status)}
                        </Badge>
                      )}
                    </span>
                  </TableRowHeader>
                  <TableCell label={t('events.registered')} className="tabular-nums md:text-end">
                    {num(item.registered)}
                  </TableCell>
                  <TableCell label={t('events.checkedIn')} className="tabular-nums md:text-end">
                    {num(item.checked_in)}
                  </TableCell>
                  <TableCell label={t('events.noShow')} className="tabular-nums md:text-end">
                    {num(item.no_show)}
                  </TableCell>
                  <TableCell
                    label={t('events.attendanceRate')}
                    className="tabular-nums md:text-end"
                  >
                    {!item.held
                      ? t('club.events.notHeld')
                      : item.registered > 0 && !usedCheckin(item)
                        ? t('club.events.notScanned')
                        : rate(item.attendance_rate)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-muted-foreground">
            {eventId ? t('club.events.emptyFiltered') : t('club.events.empty')}
          </p>
        )}
      </StatsSection>
      <StatsSection id="stats-sponsorship" title={t('club.sponsorship.title')}>
        <StatGrid>
          <Stat label={t('club.sponsorship.orders')} value={num(stats.sponsorship.orders)} />
        </StatGrid>
        <Breakdown
          title={t('club.sponsorship.byStatus')}
          rows={stats.sponsorship.by_status.map((s) => ({
            key: s.key,
            label: labelOr(tOrders, '', s.key),
            value: num(s.count),
          }))}
        />
        <LinkRow>
          <Link href={ctx.paths.sales}>{t('club.sponsorship.salesLink')}</Link>
        </LinkRow>
        {eventId ? (
          // BE-199: seçili etkinliğin satış satırları (`listOrgSales?event_id`).
          <LinkRow>
            <Link href={{ pathname: ctx.paths.sales, query: { [EVENT_PARAM]: eventId } }}>
              {t('club.sponsorship.eventSalesLink')}
            </Link>
          </LinkRow>
        ) : null}
      </StatsSection>
    </>
  );
}
