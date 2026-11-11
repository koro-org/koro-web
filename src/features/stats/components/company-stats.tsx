import { getTranslations } from 'next-intl/server';

import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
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
import { EVENT_PARAM } from '@/features/org/list';
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import type { CompanyStats, CompanySponsorshipDTO } from '@/lib/api/generated/model';

import { labelOr } from '../format';
import { Breakdown, StatsSection, statsText } from './parts';

/**
 * Şirket paneli istatistikleri (WEB-049; BE-163 `getCompanyStats`). Şirketin kendi sayıları (gönderi, beğeni,
 * iletişim talepleri, paket) tam; başkasına ait kişi sayıları (segment kitleleri, dağıtım erişimi) yalnız Go'nun
 * yayımlanmış tahmini ("< 10" / "N+"). Üniversite/bölüm/sınıf süzgeçleri (WEB-085, BE-190) yalnız kitle ve dağıtım
 * kartlarını daraltır (`filtered`: kartta not, eşik altı "yeterli veri yok"); öteki kartlar aynı kalır. Sponsorluk
 * sonuçları (BE-189) en sonda.
 */
export async function CompanyStatsView({
  stats,
  ctx,
  filtered = false,
}: {
  stats: CompanyStats;
  ctx: OrgContext;
  filtered?: boolean;
}) {
  const { t, format, num, rate, estimate, audience } = await statsText();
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
        {filtered ? <FilteredNote text={t('filters.filteredCard')} /> : null}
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
                    {audience(s.estimate, filtered)}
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
        ) : filtered ? (
          <p className="text-muted-foreground">{t('company.audience.noneFiltered')}</p>
        ) : null}
        <p className="text-sm text-muted-foreground">{t('estimate.audienceNote')}</p>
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
        {filtered ? <FilteredNote text={t('filters.filteredCard')} /> : null}
        <StatGrid className="lg:grid-cols-3">
          <Stat label={t('company.dispatches.count')} value={num(d.count)} />
          <Stat label={t('company.dispatches.eligible')} value={estimate(d.eligible, filtered)} />
          <Stat label={t('company.dispatches.sent')} value={estimate(d.sent, filtered)} />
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
      <SponsorshipSection sponsorship={stats.sponsorship} ctx={ctx} />
    </>
  );
}

function FilteredNote({ text }: { text: string }) {
  return (
    <Notice role="note" className="mb-3">
      {text}
    </Notice>
  );
}

/**
 * Sponsorluk sonuçları (WEB-085, BE-189 `sponsorship`): dönemin siparişleri ve teslim kalemleri (güncel durumlarıyla),
 * etkinlik başına satırlar (en son sipariş önce, en çok 50), teslim kanıtının varlığı ve yuvarlanmış katılım. Tutar,
 * alıcı ve kişi yok; sayılar Go'nun. Katılım `null` (etkinlik yapılmadı, hassas etkinlik, veri yok) ya da eşik altı →
 * "yeterli veri yok"; kanıt dosyası sipariş sayfasından (satır kimliği burada yok). Etkinlik satırı o etkinliğin
 * siparişlerine bağlanır (BE-199, WEB-086: `/siparisler?etkinlik=<id>`).
 */
async function SponsorshipSection({
  sponsorship: sp,
  ctx,
}: {
  sponsorship: CompanySponsorshipDTO;
  ctx: OrgContext;
}) {
  const { t, format, num } = await statsText();
  const [tOrders, tLines, tEvents] = await Promise.all([
    getTranslations('purchases.orderStatuses'),
    getTranslations('purchases.order.fulfillment'),
    getTranslations('eventsManage.statuses'),
  ]);
  const S = 'company.sponsorship' as const;
  const ordersLink = (
    <p>
      <Link href={ctx.paths.company.orders}>{t(`${S}.ordersLink`)}</Link>
    </p>
  );
  if (sp.orders === 0 && sp.events.length === 0) {
    return (
      <StatsSection id="stats-sponsorship" title={t(`${S}.title`)}>
        <EmptyState
          title={t(`${S}.empty`)}
          description={t(`${S}.emptyHint`)}
          action={<Link href={ctx.paths.offerings}>{t(`${S}.offeringsLink`)}</Link>}
        />
      </StatsSection>
    );
  }
  const participation = (count: { count: number | null; below_threshold: boolean }) =>
    count.below_threshold || count.count === null
      ? t(`${S}.belowThreshold`)
      : t('estimate.atLeast', { count: count.count });
  return (
    <StatsSection id="stats-sponsorship" title={t(`${S}.title`)}>
      <StatGrid className="lg:grid-cols-3">
        <Stat label={t(`${S}.orders`)} value={num(sp.orders)} />
        <Stat label={t(`${S}.lines`)} value={num(sp.lines)} />
        <Stat label={t(`${S}.delivered`)} value={num(sp.delivered)} />
        <Stat
          label={t(`${S}.awaitingConfirmation`)}
          value={num(sp.awaiting_confirmation)}
          hint={t(`${S}.awaitingHint`)}
        />
        <Stat label={t(`${S}.eventCount`)} value={num(sp.event_count)} />
      </StatGrid>
      <Breakdown
        title={t(`${S}.byStatus`)}
        rows={sp.by_status.map((s) => ({
          key: s.key,
          label: labelOr(tOrders, '', s.key),
          value: num(s.count),
        }))}
      />
      <Breakdown
        title={t(`${S}.byFulfillment`)}
        rows={sp.by_fulfillment.map((s) => ({
          key: s.key,
          label: labelOr(tLines, '', s.key),
          value: num(s.count),
        }))}
      />
      {sp.event_count > sp.events.length ? (
        <Notice role="note" className="mb-2">
          {t(`${S}.firstShown`, { shown: sp.events.length, total: sp.event_count })}
        </Notice>
      ) : null}
      {sp.events.length > 0 ? (
        <Table>
          <TableCaption>{t(`${S}.caption`)}</TableCaption>
          <TableHead>
            <tr>
              <TableHeader scope="col">{t(`${S}.event`)}</TableHeader>
              <TableHeader scope="col">{t(`${S}.eventOrders`)}</TableHeader>
              <TableHeader scope="col">{t(`${S}.eventDelivery`)}</TableHeader>
              <TableHeader scope="col">{t(`${S}.evidence`)}</TableHeader>
              <TableHeader scope="col">{t(`${S}.participation`)}</TableHeader>
            </tr>
          </TableHead>
          <TableBody>
            {sp.events.map((e) => (
              <TableRow key={e.event_id}>
                <TableRowHeader>
                  {e.title || t(`${S}.unreadable`)}
                  <span className="block text-sm font-normal text-muted-foreground">
                    {e.organizer_name}
                    {e.starts_at
                      ? ` · ${format.dateTime(new Date(e.starts_at), { dateStyle: 'medium' })}`
                      : null}{' '}
                    {e.status && e.status !== 'published' ? (
                      <Badge variant={statusBadgeVariant(e.status)}>
                        {labelOr(tEvents, '', e.status)}
                      </Badge>
                    ) : null}
                  </span>
                </TableRowHeader>
                <TableCell label={t(`${S}.eventOrders`)}>
                  <span className="tabular-nums">{num(e.orders)}</span>
                  {/* BE-199: o etkinliğe bağlı siparişler (`listOrgOrders?event_id`). */}
                  <Link
                    href={{
                      pathname: ctx.paths.company.orders,
                      query: { [EVENT_PARAM]: e.event_id },
                    }}
                    aria-label={t(`${S}.eventOrdersLinkLabel`, {
                      title: e.title || t(`${S}.unreadable`),
                    })}
                    className="block text-sm"
                  >
                    {t(`${S}.eventOrdersLink`)}
                  </Link>
                  {e.order_statuses.length > 0 ? (
                    <span className="block text-sm text-muted-foreground">
                      {e.order_statuses
                        .map((s) =>
                          t(`${S}.statusCount`, {
                            status: labelOr(tOrders, '', s.key),
                            count: s.count,
                          }),
                        )
                        .join(' · ')}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell label={t(`${S}.eventDelivery`)} className="tabular-nums">
                  {t(`${S}.deliveredOf`, { delivered: e.delivered, lines: e.lines })}
                </TableCell>
                <TableCell label={t(`${S}.evidence`)}>
                  {e.has_evidence ? t(`${S}.evidenceYes`) : t(`${S}.evidenceNo`)}
                  {e.evidence_rejected > 0 ? (
                    <span className="block text-sm text-destructive">
                      {t(`${S}.evidenceRejected`, { count: e.evidence_rejected })}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell label={t(`${S}.participation`)}>
                  {e.participation ? (
                    <>
                      <span className="block">
                        {t(`${S}.registered`, { value: participation(e.participation.registered) })}
                      </span>
                      <span className="block">
                        {t(`${S}.checkedIn`, { value: participation(e.participation.checked_in) })}
                      </span>
                    </>
                  ) : (
                    t(`${S}.noParticipation`)
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
      <p className="text-sm text-muted-foreground">{t(`${S}.note`)}</p>
      {ordersLink}
    </StatsSection>
  );
}
