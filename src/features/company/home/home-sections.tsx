import { CalendarIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { BosDurum } from '@/components/koro/bos-durum';
import { BolumluCubuk } from '@/components/koro/grafik/bolumlu';
import { Grafik, GrafikTablosu } from '@/components/koro/grafik/grafik';
import { IzGrafigi } from '@/components/koro/grafik/iz-grafigi';
import { metrikSayisi, type Sayi } from '@/components/koro/grafik/sayi';
import { SayiMetni, useSayiMetni } from '@/components/koro/grafik/sayi-metni';
import { cumleSayisi, GrafikKarti, KartCumlesi, SayiSeridi } from '@/components/koro/panel/ozet';
import { Ikincil } from '@/components/koro/panel/panel-p2';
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
 * yalnız token (`--veri-*`, `--veri-iz`, `--border`). Kimlikler `on` önekiyle sayfada benzersiz. Sayı şeridi, grafik
 * kartı ve iz çubukları kulüp ana sayfasıyla ortaktır (`panel/ozet.tsx`, `grafik/iz-grafigi.tsx`; WEB-197).
 */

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
  return (
    <SayiSeridi
      id={id}
      baslik={t('sayilar.baslik')}
      href={sonuclarHref}
      bag={t('sayilar.tumu')}
      sayilar={metrics.map((metric) => {
        const baglam = baglamli ? metricContext(metric, stats) : null;
        return {
          anahtar: metric.key,
          ad: t(`sayilar.ad.${metric.key}`),
          sayi: metrikSayisi(metric),
          baglam: baglam && t(`baglam.${baglam.id}`, baglam.values ?? {}),
        };
      })}
    />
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
  const girisSayisi = (row: EntryRow): Sayi =>
    row.checkedIn === null ? { tur: 'esikAlti' } : { tur: 'yaklasik', deger: row.checkedIn };
  const kayitMetni = (row: EntryRow) => metin({ tur: 'yaklasik', deger: row.registered });
  return (
    <GrafikKarti id={id} baslik={t('baslik')} href={href} bag={t('ayrinti')}>
      {chart.rows.length === 0 ? (
        <KartCumlesi>{t('bos')}</KartCumlesi>
      ) : (
        <>
          <KartCumlesi>
            {chart.total === null
              ? t('cumleToplamsiz', { count: chart.rows.length })
              : t.rich('cumle', {
                  count: chart.rows.length,
                  total: format.number(chart.total),
                  n: cumleSayisi,
                })}
          </KartCumlesi>
          <IzGrafigi
            baslik={t('baslik')}
            gosterge={{ dolu: t('gosterge.giris'), iz: t('gosterge.kayit') }}
            satirlar={chart.rows.map((row) => {
              const oran = entryRate(row);
              const yuzdesi = oran === null ? undefined : yuzde(oran);
              return {
                anahtar: row.id,
                ad: ad(row),
                deger: (
                  <>
                    <SayiMetni sayi={girisSayisi(row)} /> / {format.number(row.registered)}
                  </>
                ),
                yuzde: yuzdesi,
                cubuk: {
                  iz: row.registered,
                  dolu: row.checkedIn,
                  etiket: t(oran === null ? 'satirOransiz' : 'satir', {
                    title: ad(row),
                    kayit: kayitMetni(row),
                    giris: metin(girisSayisi(row)),
                    oran: yuzdesi ?? '',
                  }),
                },
              };
            })}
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
                      metin(girisSayisi(row)),
                      oran === null ? t('oranYok') : yuzde(oran),
                    ],
                  };
                })}
              />
            }
          />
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
    </GrafikKarti>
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
    <GrafikKarti id={id} baslik={t('baslik')} href={href} bag={t('git')}>
      {c.sent === 0 ? (
        <KartCumlesi>{t('bos')}</KartCumlesi>
      ) : (
        <>
          <KartCumlesi>
            {t.rich('cumle', {
              sent: format.number(c.sent),
              accepted: format.number(countOf(c.by_status, 'accepted')),
              pending: format.number(countOf(c.by_status, 'pending')),
              n: cumleSayisi,
            })}
          </KartCumlesi>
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
    </GrafikKarti>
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
