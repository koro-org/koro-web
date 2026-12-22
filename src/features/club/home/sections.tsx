import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { CizgiGrafigi } from '@/components/koro/grafik/cizgi-grafigi';
import { CubukListesi } from '@/components/koro/grafik/cubuk-listesi';
import { GrafikTablosu } from '@/components/koro/grafik/grafik';
import { IzGrafigi } from '@/components/koro/grafik/iz-grafigi';
import { tamSayi } from '@/components/koro/grafik/sayi';
import {
  BolumUst,
  cumleSayisi,
  GrafikKarti,
  KartCumlesi,
  SayiSeridi,
} from '@/components/koro/panel/ozet';
import { Ikincil } from '@/components/koro/panel/panel-p2';
import { baglantiClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import type { OrgContext } from '@/features/org/server/context';
import { Link } from '@/i18n/navigation';
import type {
  ClubStats,
  HomeMetricDTO,
  HomeNextEventDTO,
  MonthDTO,
} from '@/lib/api/generated/model';
import type { OrgPanelPaths } from '@/lib/routes';

import { isOngoing } from '../next-event';
import type { NextEvent } from '../server/overview';
import {
  attendanceChart,
  type AttendanceRow,
  type ClubMetricKey,
  clubNumbers,
  membershipChart,
  type RegistrationChart,
} from './model';

/**
 * Kulüp ana sayfasının bölümleri (WEB-197; tasarım `kulup-yonetim-icgoruleri-2026-12-21` §2, §5.1): sıradaki etkinlik
 * satırı, "Son 30 gün" sayıları, iki grafik (sıradaki etkinlik varsa Kayıtlar + Etkinliklere katılım, yoksa Etkinliklere
 * katılım + Üyelik). Parçalar şirket ana sayfasıyla ortaktır (`panel/ozet.tsx`, `grafik/iz-grafigi.tsx`). Kişi adı, kişiye göre sıralama ve kulüpler arası kıyas yoktur (§4).
 */

/** Sıradaki etkinlik: tek satır, sayfanın en üstünde. Dönemden bağımsızdır. */
export function SiradakiEtkinlik({
  next,
  paths,
  now,
}: {
  next: NextEvent;
  paths: OrgPanelPaths;
  now: Date;
}) {
  const t = useTranslations('club.home.siradaki');
  return (
    <section aria-labelledby="kulup-siradaki" className="m-0 flex flex-col gap-3">
      <BolumUst id="kulup-siradaki" baslik={t('baslik')} />
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-y py-3">
        {next.state === 'found' ? (
          <SiradakiSatir next={next} paths={paths} now={now} />
        ) : (
          <>
            <p className="m-0">{t('yok')}</p>
            <Link href={paths.events} className={baglantiClassName}>
              {t('etkinlikler')}
            </Link>
          </>
        )}
      </div>
    </section>
  );
}

function SiradakiSatir({
  next: { event, details },
  paths,
  now,
}: {
  next: Extract<NextEvent, { state: 'found' }>;
  paths: OrgPanelPaths;
  now: Date;
}) {
  const t = useTranslations('club.home.siradaki');
  const eventPaths = paths.event(event.event_id);
  const count = event.registered;
  // Ayrıntı okunamadıysa etkinliğin kayıt alıp almadığı bilinmez: 0 yazılmaz, sayı varsa yazılır.
  const kayitAliyor = details ? details.requiresRegistration : count > 0;
  const kayit = kayitAliyor
    ? details?.capacity
      ? t('kayitKontenjan', { count, capacity: details.capacity })
      : t('kayit', { count })
    : details
      ? t('kayitsiz')
      : null;
  return (
    <>
      <p className="m-0 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
        <Link
          href={eventPaths.home}
          className="inline-flex min-h-8 min-w-0 items-center font-semibold text-foreground hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {event.title}
        </Link>
        <span className="text-sm text-muted-foreground tabular-nums">
          {isOngoing(event, now) ? <>{t('suruyor')} · </> : null}
          <EtkinlikZamani event={event} timeZone={details?.timeZone} now={now} />
          {kayit ? <> · {kayit}</> : null}
        </span>
      </p>
      {kayitAliyor || details?.door ? (
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {kayitAliyor ? (
            <Link href={eventPaths.registrations} className={baglantiClassName}>
              {t('kayitlar')}
            </Link>
          ) : null}
          {details?.door ? (
            <Link
              href={eventPaths.door}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {t('kapi')}
            </Link>
          ) : null}
        </span>
      ) : null}
    </>
  );
}

/** "30 Aralık Çarşamba 18:00" (etkinliğin saat diliminde); başka yıldaysa yıl da yazar. */
function EtkinlikZamani({
  event,
  timeZone = 'Europe/Istanbul',
  now,
}: {
  event: Pick<HomeNextEventDTO, 'starts_at'>;
  timeZone?: string;
  now: Date;
}) {
  const format = useFormatter();
  const start = new Date(event.starts_at);
  const year = (value: Date) => format.dateTime(value, { year: 'numeric', timeZone });
  return (
    <time dateTime={event.starts_at}>
      {format.dateTime(start, {
        day: 'numeric',
        month: 'long',
        weekday: 'long',
        ...(year(start) === year(now) ? {} : { year: 'numeric' }),
        timeZone,
      })}{' '}
      {format.dateTime(start, { hour: '2-digit', minute: '2-digit', timeZone })}
    </time>
  );
}

const SAYI_YOLU: Record<ClubMetricKey, (paths: OrgPanelPaths) => string> = {
  members: (p) => p.members,
  registrations: (p) => p.events,
  attendance_rate: (p) => p.results,
  sponsorship_orders: (p) => p.sales,
};

/** "Son 30 gün": üye, etkinlik kaydı, katılım oranı ve ticareti açık kulüpte sponsorluk siparişi. */
export function KulupSayilari({
  metrics,
  stats,
  commerce,
  paths,
  baglamli = true,
}: {
  metrics: readonly HomeMetricDTO[];
  /** Aynı dönemin istatistiği; okunamadıysa `null`. */
  stats: ClubStats | null;
  commerce: boolean;
  paths: OrgPanelPaths;
  /** Sayıların altında cümle olsun mu (yeni kulüpte yok). */
  baglamli?: boolean;
}) {
  const t = useTranslations('club.home');
  return (
    <SayiSeridi
      id="kulup-sayilar"
      baslik={t('sayilar.baslik')}
      href={paths.results}
      bag={t('sayilar.tumu')}
      sayilar={clubNumbers(metrics, stats, commerce).map(({ key, sayi, context }) => ({
        anahtar: key,
        ad: t(`sayilar.ad.${key}`),
        sayi,
        baglam: baglamli && context ? t(`baglam.${context.id}`, context.values) : null,
        href: SAYI_YOLU[key](paths),
      }))}
    />
  );
}

/**
 * Koro ekibi kulübün üyesi değilse hassas kategorideki etkinlikleri hiçbir sayıda görmez (BE-295). Yanıt böyle bir
 * etkinliğin olup olmadığını söylemez; cümle de bu yüzden her kulüpte aynıdır, koşula bağlanmaz.
 */
export function HassasKategoriNotu({ ctx }: { ctx: Pick<OrgContext, 'platformAdmin' | 'role'> }) {
  const t = useTranslations('club.home');
  return ctx.platformAdmin && !ctx.role ? <Ikincil>{t('hassasKategori')}</Ikincil> : null;
}

/**
 * Sıradaki etkinliğin gün gün kaydı, önceki etkinlikle aynı "kalan gün"de (WEB-202). Kulübün kendi sayısıdır; kişi yok.
 */
export function KayitGrafigi({ chart, paths }: { chart: RegistrationChart; paths: OrgPanelPaths }) {
  const t = useTranslations('club.home.kayitlar');
  const format = useFormatter();
  const { title, daysLeft, count, points, previous, span, drawn, table } = chart;
  const n = (value: number) => format.number(value);
  const cizgi = (list: RegistrationChart['points']) => [
    list.map((point) => ({ x: span - point.daysLeft, y: point.count })),
  ];
  const karsilastirma = previous?.comparable ? previous : null;
  const buEtkinlik = t('buEtkinlik');
  const oncekiEtkinlik = t('oncekiEtkinlik');
  return (
    <GrafikKarti
      id="kulup-kayitlar"
      baslik={t('baslik', { title })}
      href={paths.event(chart.eventId).registrations}
      bag={t('git')}
    >
      <KartCumlesi>
        {t.rich('simdi', { days: daysLeft, count, n: cumleSayisi })}
        {karsilastirma ? (
          <>
            {' '}
            {t.rich('onceki', {
              title: karsilastirma.title,
              days: daysLeft,
              count: karsilastirma.count,
              n: cumleSayisi,
            })}
          </>
        ) : null}
      </KartCumlesi>
      {drawn ? (
        <CizgiGrafigi
          baslik={t('grafik')}
          etiket={t(karsilastirma ? 'etiketOnceki' : 'etiket', {
            days: daysLeft,
            count,
            previous: karsilastirma?.count ?? 0,
          })}
          enSag={span}
          sayi={n}
          uclar={[t('gunKala', { days: span }), t('etkinlikGunu')]}
          dikey={{ x: span - daysLeft, ad: t('bugun') }}
          seriler={[
            {
              anahtar: 'bu',
              ad: buEtkinlik,
              parcalar: cizgi(points),
              isaret: { x: span - daysLeft, y: count, metin: n(count) },
            },
            ...(previous
              ? [
                  {
                    anahtar: 'onceki',
                    // Cümlede adı geçmiyorsa hangi etkinlik olduğu göstergede yazar.
                    ad: karsilastirma ? oncekiEtkinlik : t('oncekiAdli', { title: previous.title }),
                    parcalar: cizgi(previous.points),
                    karsilastirma: true,
                    isaret: karsilastirma
                      ? {
                          x: span - daysLeft,
                          y: karsilastirma.count,
                          metin: n(karsilastirma.count),
                        }
                      : undefined,
                  },
                ]
              : []),
          ]}
          tablo={
            <GrafikTablosu
              baslik={t('grafik')}
              sutunlar={[t('tablo.gun'), buEtkinlik, ...(previous ? [oncekiEtkinlik] : [])]}
              satirlar={table.map((row) => ({
                ad:
                  row.daysLeft === daysLeft
                    ? t('tablo.bugun', { days: daysLeft })
                    : gun(row.daysLeft),
                degerler: [
                  row.count === null ? t('tablo.yok') : n(row.count),
                  ...(row.previous === null ? [] : [n(row.previous)]),
                ],
              }))}
            />
          }
        />
      ) : null}
    </GrafikKarti>
  );

  function gun(days: number) {
    return days === 0 ? t('etkinlikGunu') : t('gunKala', { days });
  }
}

/** Son biten etkinliklerde kayıt ve gelenler. Okutma kullanılmayan etkinlik %0 değil, "Girişte bilet okutulmadı". */
export function KatilimGrafigi({
  stats,
  paths,
  now,
}: {
  stats: ClubStats;
  paths: OrgPanelPaths;
  now: Date;
}) {
  const t = useTranslations('club.home.katilim');
  const format = useFormatter();
  const { rows, more, total } = attendanceChart(stats.events.items, now);
  const n = (value: number) => format.number(value);
  const yuzde = (row: AttendanceRow) =>
    row.rate === null
      ? undefined
      : format.number(row.rate, { style: 'percent', maximumFractionDigits: 0 });
  const kart = (children: ReactNode) => (
    <GrafikKarti id="kulup-katilim" baslik={t('baslik')} href={paths.results} bag={t('ayrinti')}>
      {children}
    </GrafikKarti>
  );
  if (rows.length === 0) {
    return kart(
      <>
        <KartCumlesi>{t('bos')}</KartCumlesi>
        <KartEylemi href={paths.newEvent}>{t('bosEylem')}</KartEylemi>
      </>,
    );
  }
  const kayitli = rows.some((row) => row.registered > 0);
  return kart(
    <>
      <KartCumlesi>
        {total
          ? t.rich(total.checkedIn > 0 ? 'cumle' : 'cumleGelenYok', { ...total, n: cumleSayisi })
          : kayitli
            ? t('okutulmadiCumle', { count: rows.length })
            : t('kayitYokCumle', { count: rows.length })}
      </KartCumlesi>
      <IzGrafigi
        baslik={t('baslik')}
        gosterge={{ dolu: t('gosterge.gelen'), iz: t('gosterge.kayitli') }}
        satirlar={rows.map((row) => {
          const ortak = {
            anahtar: row.id,
            ad: row.title,
            href: paths.event(row.id).registrations,
          };
          if (row.registered === 0) return { ...ortak, deger: t('kayitYok') };
          if (row.checkedIn === null) return { ...ortak, deger: t('okutulmadi') };
          const oran = yuzde(row);
          return {
            ...ortak,
            deger: `${n(row.checkedIn)} / ${n(row.registered)}`,
            yuzde: oran,
            cubuk: {
              iz: row.registered,
              dolu: row.checkedIn,
              etiket: t(oran ? 'satir' : 'satirOransiz', {
                title: row.title,
                registered: row.registered,
                checkedIn: row.checkedIn,
                oran: oran ?? '',
              }),
            },
          };
        })}
        tablo={
          <GrafikTablosu
            baslik={t('baslik')}
            sutunlar={[
              t('tablo.etkinlik'),
              t('gosterge.kayitli'),
              t('gosterge.gelen'),
              t('tablo.oran'),
            ]}
            satirlar={rows.map((row) => ({
              ad: row.title,
              degerler: [
                n(row.registered),
                row.checkedIn === null ? t('tablo.okutulmadi') : n(row.checkedIn),
                yuzde(row) ??
                  t(row.checkedIn === null || row.registered === 0 ? 'tablo.yok' : 'tablo.gizli'),
              ],
            }))}
          />
        }
      />
      {total || !kayitli ? null : <Ikincil>{t('okutmaIpucu')}</Ikincil>}
      <Ikincil>{t(more ? 'kapsamSon' : 'kapsam', { count: rows.length })}</Ikincil>
    </>,
  );
}

/** Aylara göre katılanlar; ayrılanlar "Tablo olarak gör"de. Ana sayfada son altı ay, Sonuçlar'da seçili dönem. */
export function UyelikCubuklari({
  months,
  thisMonth,
  yilli = false,
  baslikGizli = true,
}: {
  months: readonly MonthDTO[];
  /** İçinde olunan ay, `YYYY-MM` (Europe/Istanbul). */
  thisMonth: string;
  /** Ay adında yıl da yazsın mı (bir yıla yayılan dönem). */
  yilli?: boolean;
  /** Çevresinde grafiği adlandıran başlık yoksa `false`. */
  baslikGizli?: boolean;
}) {
  const t = useTranslations('club.home.uyelik');
  const format = useFormatter();
  const ay = (month: string) =>
    month === thisMonth
      ? t('buAy')
      : format.dateTime(new Date(`${month}-15T12:00:00Z`), {
          month: 'long',
          ...(yilli ? { year: 'numeric' } : {}),
          timeZone: 'Europe/Istanbul',
        });
  return (
    <CubukListesi
      baslik={t('grafik')}
      baslikGizli={baslikGizli}
      tablo={{ ad: t('tablo.ay'), deger: t('tablo.katilan'), ek: [t('tablo.ayrilan')] }}
      satirlar={months.map((month) => ({
        anahtar: month.month,
        ad: ay(month.month),
        deger: tamSayi(month.joined),
        ek: [format.number(month.left)],
      }))}
    />
  );
}

/** Üyelik kartı: sıradaki etkinliğin kaydı çizilmiyorsa ana sayfanın ikinci grafiği. */
export function UyelikGrafigi({
  stats,
  paths,
  thisMonth,
}: {
  stats: ClubStats;
  paths: OrgPanelPaths;
  /** İçinde olunan ay, `YYYY-MM` (Europe/Istanbul). */
  thisMonth: string;
}) {
  const t = useTranslations('club.home.uyelik');
  const { months, joined, left, drawn } = membershipChart(stats.members.monthly);
  const bos = stats.members.active === 0 && joined === 0 && left === 0;
  return (
    <GrafikKarti id="kulup-uyelik" baslik={t('baslik')} href={paths.members} bag={t('git')}>
      {bos ? (
        <>
          <KartCumlesi>{t('bos')}</KartCumlesi>
          <KartEylemi href={paths.invitations}>{t('bosEylem')}</KartEylemi>
        </>
      ) : (
        <KartCumlesi>
          {t.rich(
            joined > 0
              ? left > 0
                ? 'cumle'
                : 'cumleKatilan'
              : left > 0
                ? 'cumleAyrilan'
                : 'cumleAyni',
            { joined, left, n: cumleSayisi },
          )}
        </KartCumlesi>
      )}
      {drawn ? <UyelikCubuklari months={months} thisMonth={thisMonth} /> : null}
    </GrafikKarti>
  );
}

function KartEylemi({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={`${buttonVariants({ variant: 'outline', size: 'sm' })} self-start`}
    >
      {children}
    </Link>
  );
}

/** Yeni kulüp: grafiklerin yerinde tek kutu. */
export function KulupBos({ newEventHref }: { newEventHref: string }) {
  const t = useTranslations('club.home.bos');
  return (
    <BosDurum
      kind="start"
      title={t('baslik')}
      description={t('metin')}
      action={
        <Link href={newEventHref} className={buttonVariants()}>
          {t('eylem')}
        </Link>
      }
    />
  );
}
