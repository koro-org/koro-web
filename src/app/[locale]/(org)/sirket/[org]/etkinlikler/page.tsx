import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { getFormatter, getLocale, getNow, getTranslations } from 'next-intl/server';

import { BosDurum } from '@/components/koro/bos-durum';
import { dayKey } from '@/components/koro/dates';
import { PanelBant, PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { FiltreBos } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { LinkTabs } from '@/components/ui/link-tabs';
import { CalendarFilter } from '@/features/company/calendar/components/calendar-filter';
import { CompanyCalendar } from '@/features/company/calendar/components/company-calendar';
import {
  CALENDAR_DATE_PARAM,
  CALENDAR_TIME_ZONE,
  CALENDAR_VIEWS,
  calendarHref,
  calendarQuery,
  calendarWindow,
  hasFilters,
  readCalendarParams,
  viewDate,
} from '@/features/company/calendar/model';
import { loadCalendar } from '@/features/company/calendar/server/load';
import { inquiryAccess } from '@/features/club-inquiries/model';
import { inquiriesOpen } from '@/features/club-inquiries/server/status';
import { companyTitle } from '@/features/company/metadata';
import { companyAdminHint } from '@/features/company/roles';
import type { SearchParams } from '@/features/org/list';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import { universityFilterOptions } from '@/features/public/university-filter';
import { Link } from '@/i18n/navigation';
import type { Locale } from '@/i18n/routing';

export const generateMetadata = companyTitle('calendar');

const PERIOD_ID = 'takvim-donem';

/**
 * Şirket paneli › Etkinlikler › Takvim (WEB-186; tasarım `sirket-takvim-takip-2026-12-21.md` §6.2): kulüp ve
 * üniversitelerin yayımlanmış, herkese açık etkinlikleri ay, hafta ve liste görünümünde (`?gorunum=`, `?tarih=`),
 * süzgeçlerle; etkinliğe basınca yan panel (`?secili=`). Veri tek istekte `listCompanyCalendar` (WEB-188, BE-287):
 * izleme işareti (aşama noktası), yöneticide "Sponsorsun" ve "Paket var" işaretleri; "Yalnız izlenenler" ve aşama
 * süzgecini Go uygular. İşe alım rolü de görür; Sponsorluk bloğu yalnız yöneticide. İzleme (WEB-187): yan panelde
 * "İzlemeye al" ve kaydın alanları. Kurumlar arası yazışma açıksa panelde "Kulübe yaz" (WEB-189).
 */
export default async function Page({
  params,
  searchParams,
}: OrgRouteParams & { searchParams: Promise<SearchParams> }) {
  const ctx = await openOrgPage(params, 'company');
  return guardOrgPage(async () => {
    const [search, now, locale] = await Promise.all([searchParams, getNow(), getLocale()]);
    const today = dayKey(now, CALENDAR_TIME_ZONE);
    const { view, anchor, filters, selected } = readCalendarParams(search, today);
    const window = calendarWindow(view, anchor, today);
    const pathname = ctx.paths.company.calendar;
    const [t, format, { events, tracking, truncated }, universities, inquiries] = await Promise.all(
      [
        getTranslations('company.calendar'),
        getFormatter(),
        loadCalendar(ctx.orgId, filters, window),
        universityFilterOptions(locale as Locale),
        inquiriesOpen(ctx),
      ],
    );
    const date = viewDate(view, anchor);
    const query = calendarQuery({ view, filters, date });
    const at = (to: string) => ({ pathname, query: { ...query, [CALENDAR_DATE_PARAM]: to } });
    const periodDate = (day: string) => new Date(`${day}T12:00:00Z`);
    const periodLabel =
      view === 'hafta'
        ? format.dateTimeRange(periodDate(window.period.start), periodDate(window.period.end), {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
          })
        : format.dateTime(periodDate(window.period.start), {
            month: 'long',
            year: 'numeric',
            timeZone: 'UTC',
          });
    const unit = view === 'hafta' ? 'week' : 'month';
    const keep = calendarQuery({ view, filters: {}, date });
    const filtered = hasFilters(filters);

    return (
      <main id="main">
        <PanelSayfa genis>
          <PanelBaslik>{t('title')}</PanelBaslik>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <nav aria-label={t('periodNav')} className="flex flex-wrap items-center gap-2">
              <Link
                href={at(window.prev)}
                aria-label={t(`prev.${unit}`)}
                className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
              >
                <ChevronLeftIcon aria-hidden="true" />
              </Link>
              <h2 id={PERIOD_ID} className="m-0 min-w-[10ch] text-center panel-baslik-2">
                {periodLabel}
              </h2>
              <Link
                href={at(window.next)}
                aria-label={t(`next.${unit}`)}
                className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })}
              >
                <ChevronRightIcon aria-hidden="true" />
              </Link>
              <Link
                href={at(window.current)}
                aria-current={window.current === date ? 'true' : undefined}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {t('today')}
              </Link>
            </nav>
            <LinkTabs
              label={t('viewLabel')}
              value={view}
              className="mb-0"
              items={CALENDAR_VIEWS.map((value) => ({
                value,
                label: t(`views.${value}`),
                href: calendarHref(
                  pathname,
                  calendarQuery({ view: value, filters, date: viewDate(value, anchor) }),
                ),
              }))}
            />
          </div>
          <CalendarFilter
            filters={filters}
            keep={keep}
            clearHref={{ pathname, query: keep }}
            universities={universities}
          />
          {truncated ? <PanelBant ton="uyari">{t('truncated')}</PanelBant> : null}
          {events.length === 0 ? (
            filtered ? (
              <FiltreBos title={t('noResults')} clearHref={{ pathname, query: keep }} />
            ) : (
              <BosDurum
                kind="start"
                title={t('empty')}
                action={
                  <Link href={at(window.next)} className={buttonVariants({ size: 'sm' })}>
                    {t(`goNext.${unit}`)}
                  </Link>
                }
              />
            )
          ) : (
            <CompanyCalendar
              orgId={ctx.orgId}
              view={view}
              days={window.days}
              period={window.period}
              today={today}
              events={events}
              tracking={tracking}
              {...(selected ? { selectedId: selected } : {})}
              admin={companyAdminHint(ctx.role)}
              {...(inquiries ? { inquiries: inquiryAccess(ctx.org.status) } : {})}
              pathname={pathname}
              query={query}
              labelledBy={PERIOD_ID}
            />
          )}
        </PanelSayfa>
      </main>
    );
  });
}
