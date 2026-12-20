import { CalendarIcon, ChevronRightIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { BolumluCubuk } from '@/components/koro/grafik/bolumlu';
import { esikAltiDokusu, Grafik, GrafikTablosu } from '@/components/koro/grafik/grafik';
import { ESIK_ALTI_ORANI, oranSinifi } from '@/components/koro/grafik/oran';
import { metrikSayisi } from '@/components/koro/grafik/sayi';
import { SayiMetni, useSayiMetni } from '@/components/koro/grafik/sayi-metni';
import { Ikincil, YalinKart } from '@/components/koro/panel/panel-p2';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import type { CompanyStats, HomeMetricDTO, SponsoredEventDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

import { CONTACT_ORDER, type CompanyMetricKey, countOf, ordered } from '../insights/model';
import {
  type EntryRow,
  entryChart,
  entryRate,
  metricContext,
  nextSponsoredEvent,
} from './home-model';

/**
 * Şirket paneli Ana sayfa bölümleri (WEB-168; koro-design v1.2 `sayfalar/panel/genel-bakis.mjs`, `panel.css` `s1-*`,
 * `s2-*`): az kart, çok tipografi. (a) "Son 30 gün": tek şeritte dört sayı, her birinin altında bağlam cümlesi;
 * (b) iki grafik kartı: Etkinliklere giriş ve İletişim talepleri. Trend ve önceki dönem yok (sözleşmede yok). Renkler
 * yalnız token (`--veri-*`, `--veri-iz`, `--border`). Kimlikler `on` önekiyle sayfada benzersiz.
 */

const N = (chunks: ReactNode) => <strong className="font-bold tabular-nums">{chunks}</strong>;

const bagSinifi =
  'inline-flex min-h-11 items-center gap-1 rounded-sm text-[13px] leading-[18px] font-medium whitespace-nowrap text-muted-foreground no-underline hover:text-foreground hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-8';

/** Bölüm üstü (`s1-bolum__ust`): küçük başlık solda, ikincil bağlantı sağda. */
function BolumUst({
  id,
  baslik,
  href,
  bag,
}: {
  id: string;
  baslik: string;
  href?: string;
  bag?: string;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
      <h2
        id={id}
        className="m-0 text-[13px] leading-[18px] font-semibold tracking-[0.01em] text-muted-foreground"
      >
        {baslik}
      </h2>
      {href && bag ? (
        <Link href={href} className={bagSinifi}>
          {bag}
          <ChevronRightIcon aria-hidden="true" className="size-3.5" />
        </Link>
      ) : null}
    </div>
  );
}

type Metric = HomeMetricDTO & { key: CompanyMetricKey };

/**
 * "Son 30 gün" (prototip `dortSayi`): `getOrgHomeSummary.metrics` Go sırasıyla; `value: null` oran → "veri yok".
 * `baglamli` (dolu sayfa): her sayının altında `getCompanyStats`'tan tek cümle (`metricContext`); boş sayfada yok.
 */
export function SonOtuzGun({
  on,
  metrics,
  stats,
  sonuclarHref,
  baglamli = true,
}: {
  on: string;
  metrics: readonly Metric[];
  stats: CompanyStats | null | undefined;
  sonuclarHref: string;
  baglamli?: boolean;
}) {
  const t = useTranslations('company.home');
  const id = `${on}-sayilar`;
  if (metrics.length === 0) return null;
  return (
    <section aria-labelledby={id} className="m-0 flex flex-col gap-3">
      <BolumUst id={id} baslik={t('sayilar.baslik')} href={sonuclarHref} bag={t('sayilar.tumu')} />
      <dl className="m-0 grid grid-cols-2 border-y lg:grid-cols-4">
        {metrics.map((metric) => {
          const sayi = metrikSayisi(metric);
          const baglam = baglamli ? metricContext(metric, stats) : null;
          return (
            <div
              key={metric.key}
              className="flex min-w-0 flex-col gap-1 py-4 pr-4 even:border-l even:pl-4 even:pr-0 [&:nth-child(n+3)]:border-t lg:px-6 lg:py-5 lg:first:pl-0 lg:even:pr-6 lg:[&:nth-child(n+2)]:border-l lg:[&:nth-child(n+3)]:border-t-0"
            >
              <dt className="text-[13px] leading-[18px] font-medium text-muted-foreground">
                {t(`sayilar.ad.${metric.key}`)}
              </dt>
              <dd
                className={cn(
                  'm-0',
                  sayi.tur === 'veriYok'
                    ? 'text-lg leading-[34px] font-medium text-muted-foreground'
                    : 'panel-sayi',
                )}
              >
                <SayiMetni sayi={sayi} />
              </dd>
              {baglam ? (
                <dd className="m-0 text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                  {t(`baglam.${baglam.id}`, baglam.values ?? {})}
                </dd>
              ) : null}
            </div>
          );
        })}
      </dl>
    </section>
  );
}

/** Kayıt izi + giriş çubuğu (prototip `s2-giris__iz`): ortak ölçek en büyük kayıt; eşik altı giriş taralı, sabit boy. */
function GirisIzi({ row, max, etiket }: { row: EntryRow; max: number; etiket: string }) {
  return (
    <span role="img" aria-label={etiket} className="relative block h-3">
      <span
        className={cn(
          'absolute inset-y-0 left-0 w-(--oran) rounded-[4px] bg-(--veri-iz) ring-1 ring-border ring-inset',
          oranSinifi(row.registered, max),
        )}
      />
      <span
        className={cn(
          'absolute inset-y-0 left-0 w-(--oran) rounded-[4px]',
          row.checkedIn === null
            ? cn(ESIK_ALTI_ORANI, esikAltiDokusu)
            : cn('bg-(--veri-1)', oranSinifi(row.checkedIn, max)),
        )}
      />
    </span>
  );
}

/**
 * "Etkinliklere giriş" (prototip `girisGrafigi`): içgörü cümlesi + her etkinlikte "giriş / kayıt %yüzde" ve iz +
 * gösterge + "Tablo olarak gör" + "Sıradaki". Giriş 10'un altındaysa (Go `null`) "10’dan az" yazılır, yüzde ve
 * toplam çizilmez. Kapsam yazılıdır: yalnız dönemde sipariş verilen etkinlikler.
 */
export function GirisGrafigi({
  on,
  events,
  href,
}: {
  on: string;
  events: readonly SponsoredEventDTO[];
  href: string;
}) {
  const t = useTranslations('company.home.giris');
  const tDurum = useTranslations('company.insights.sponsor');
  const format = useFormatter();
  const metin = useSayiMetni();
  const id = `${on}-giris`;
  const chart = entryChart(events);
  const next = nextSponsoredEvent(events);
  const yuzde = (oran: number) =>
    format.number(oran, { style: 'percent', maximumFractionDigits: 0 });
  const ad = (row: EntryRow) => row.title || tDurum('okunamadi');
  const girisMetni = (row: EntryRow) =>
    metin(row.checkedIn === null ? { tur: 'esikAlti' } : { tur: 'yaklasik', deger: row.checkedIn });
  const kayitMetni = (row: EntryRow) => metin({ tur: 'yaklasik', deger: row.registered });
  return (
    <YalinKart aria-labelledby={id} className="gap-4 lg:px-6 lg:py-5">
      <BolumUst id={id} baslik={t('baslik')} href={href} bag={t('ayrinti')} />
      {chart.rows.length === 0 ? (
        <p className="m-0 text-lg leading-[26px] font-medium tracking-[-0.01em]">{t('bos')}</p>
      ) : (
        <>
          <p className="m-0 text-lg leading-[26px] font-medium tracking-[-0.01em]">
            {chart.total === null
              ? t('cumleToplamsiz', { count: chart.rows.length })
              : t.rich('cumle', {
                  count: chart.rows.length,
                  total: format.number(chart.total),
                  n: N,
                })}
          </p>
          <Grafik
            baslik={t('baslik')}
            baslikGizli
            tablo={
              <GrafikTablosu
                baslik={t('baslik')}
                sutunlar={[
                  t('tablo.etkinlik'),
                  t('tablo.kayit'),
                  t('tablo.giris'),
                  t('tablo.oran'),
                ]}
                satirlar={chart.rows.map((row) => {
                  const oran = entryRate(row);
                  return {
                    ad: ad(row),
                    degerler: [
                      kayitMetni(row),
                      girisMetni(row),
                      oran === null ? t('oranYok') : yuzde(oran),
                    ],
                  };
                })}
              />
            }
          >
            <ul className="m-0 flex list-none flex-col gap-4 p-0">
              {chart.rows.map((row) => {
                const oran = entryRate(row);
                const etiket = t(oran === null ? 'satirOransiz' : 'satir', {
                  title: ad(row),
                  kayit: kayitMetni(row),
                  giris: girisMetni(row),
                  oran: oran === null ? '' : yuzde(oran),
                });
                return (
                  <li key={row.id} className="flex flex-col gap-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-[13px] leading-[18px]">
                      <span className="min-w-0 truncate font-medium">{ad(row)}</span>
                      <span className="shrink-0 text-muted-foreground tabular-nums">
                        <SayiMetni
                          sayi={
                            row.checkedIn === null
                              ? { tur: 'esikAlti' }
                              : { tur: 'yaklasik', deger: row.checkedIn }
                          }
                        />{' '}
                        / {format.number(row.registered)}
                        {oran === null ? null : (
                          <span className="ml-1.5 font-bold text-foreground">{yuzde(oran)}</span>
                        )}
                      </span>
                    </div>
                    <GirisIzi row={row} max={chart.max} etiket={etiket} />
                  </li>
                );
              })}
            </ul>
            <p className="m-0 flex flex-wrap gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block size-2.5 rounded-[3px] bg-(--veri-1)"
                />
                {t('gosterge.giris')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="inline-block size-2.5 rounded-[3px] bg-(--veri-iz) ring-1 ring-border ring-inset"
                />
                {t('gosterge.kayit')}
              </span>
            </p>
          </Grafik>
        </>
      )}
      {chart.hidden > 0 ? <Ikincil>{t('gizli', { count: chart.hidden })}</Ikincil> : null}
      <Ikincil>{t('kapsam')}</Ikincil>
      {next ? (
        <p className="m-0 flex items-center gap-2 border-t pt-3 text-[13px] leading-[18px] text-muted-foreground">
          <CalendarIcon aria-hidden="true" className="size-3.5 shrink-0" />
          {t('siradaki', {
            title: next.title,
            date: format.dateTime(new Date(next.starts_at), {
              day: 'numeric',
              month: 'short',
              timeZone: 'Europe/Istanbul',
            }),
          })}
        </p>
      ) : null}
    </YalinKart>
  );
}

/** Bölümlü çubuğun `veri` paletiyle aynı sıra (gösterge kareleri). */
const VERI = [
  'bg-(--veri-1)',
  'bg-(--veri-2)',
  'bg-(--veri-3)',
  'bg-(--veri-4)',
  'bg-(--veri-5)',
] as const;

/**
 * "İletişim talepleri" (prototip `talepGrafigi`): içgörü cümlesi + bölümlü çubuk (sabit sıra: kabul, bekliyor, ret,
 * süresi doldu, geri çekildi; kategorik `--veri-1…5`) + gösterge + "Tablo olarak gör". Talep yoksa tek cümle.
 */
export function TalepGrafigi({
  on,
  stats,
  href,
}: {
  on: string;
  stats: CompanyStats;
  href: string;
}) {
  const t = useTranslations('company.home.talep');
  const tDurum = useTranslations('company.insights');
  const format = useFormatter();
  const id = `${on}-talep`;
  const c = stats.contact_requests;
  const sira = [
    'accepted',
    'pending',
    'declined',
    'expired',
    'withdrawn',
  ] as const satisfies readonly (typeof CONTACT_ORDER)[number][];
  const parcalar = ordered(c.by_status, sira).map((s) => ({
    anahtar: s.key,
    ad: tDurum(`talepDurumu.${s.key}`),
    deger: s.count,
  }));
  return (
    <YalinKart aria-labelledby={id} className="gap-4 lg:px-6 lg:py-5">
      <BolumUst id={id} baslik={t('baslik')} href={href} bag={t('git')} />
      {c.sent === 0 ? (
        <p className="m-0 text-lg leading-[26px] font-medium tracking-[-0.01em]">{t('bos')}</p>
      ) : (
        <>
          <p className="m-0 text-lg leading-[26px] font-medium tracking-[-0.01em]">
            {t.rich('cumle', {
              sent: format.number(c.sent),
              accepted: format.number(countOf(c.by_status, 'accepted')),
              pending: format.number(countOf(c.by_status, 'pending')),
              n: N,
            })}
          </p>
          <Grafik
            baslik={t('baslik')}
            baslikGizli
            tablo={
              <GrafikTablosu
                baslik={t('baslik')}
                sutunlar={[tDurum('durum'), tDurum('sayi')]}
                satirlar={parcalar.map((p) => ({ ad: p.ad, degerler: [format.number(p.deger)] }))}
              />
            }
          >
            <BolumluCubuk etiket={t('baslik')} parcalar={parcalar} palet="veri" olcu="orta" />
            <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-[13px] leading-[18px] text-muted-foreground">
              {parcalar.map((p, i) => (
                <li key={p.anahtar} className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={cn('inline-block size-2.5 shrink-0 rounded-[3px]', VERI[i])}
                  />
                  {p.ad}{' '}
                  <strong className="font-semibold text-foreground tabular-nums">
                    {format.number(p.deger)}
                  </strong>
                </li>
              ))}
            </ul>
          </Grafik>
        </>
      )}
    </YalinKart>
  );
}

/**
 * Boş akış (prototip `bosAkis`): "Henüz sponsorlu etkinliğin yok." + Duyuru yaz. İncelemedeki şirkette düğme kapalı
 * ve nedeni yazılı (A22).
 */
export function AnaSayfaBos({
  on,
  yazHref,
  incelemede = false,
}: {
  on: string;
  yazHref: string;
  incelemede?: boolean;
}) {
  const t = useTranslations('company.home.bos');
  const tOnay = useTranslations('company.insights.onay');
  const neden = `${on}-neden`;
  return (
    <section className="m-0 border-t py-8">
      <BosDurum
        kind="start"
        title={t('baslik')}
        description={t('metin')}
        action={
          incelemede ? undefined : (
            <Link href={yazHref} className={buttonVariants()}>
              {t('eylem')}
            </Link>
          )
        }
      />
      {incelemede ? (
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button type="button" disabled aria-describedby={neden} className={buttonVariants()}>
            {t('eylem')}
          </button>
          <Ikincil id={neden}>{tOnay('neden')}</Ikincil>
        </div>
      ) : null}
    </section>
  );
}
