import {
  ChevronRightIcon,
  CircleAlertIcon,
  ClipboardCheckIcon,
  InfoIcon,
  WalletIcon,
} from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { Basamak } from '@/components/koro/grafik/basamak';
import { Bolumlu } from '@/components/koro/grafik/bolumlu';
import { CubukListesi } from '@/components/koro/grafik/cubuk-listesi';
import { OlcerListesi } from '@/components/koro/grafik/olcer';
import { kitleTahmini, metrikSayisi, tamSayi, ulasilanKitle } from '@/components/koro/grafik/sayi';
import { SayiMetni } from '@/components/koro/grafik/sayi-metni';
import {
  cumleSinifi,
  IcgoruKarti,
  Ikincil,
  IstatKutulari,
  KapsamRozeti,
  KartEtiketi,
  Vurgu,
  YalinKart,
} from '@/components/koro/panel/panel-p2';
import { Button, buttonVariants } from '@/components/ui/button';
import { deliveryHref } from '@/features/purchases/delivery';
import { Link } from '@/i18n/navigation';
import type { CompanyStats, HomeMetricDTO, HomeTodoDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

import {
  CONTACT_ORDER,
  type CompanyMetricKey,
  type CompanyTodoKey,
  DISPATCH_ORDER,
  FULFILLMENT_ORDER,
  countOf,
  headlineFeature,
  ordered,
  visibleTodos,
} from './model';

/**
 * Şirket paneli içgörü kartları (WEB-113; prototip P2 `icgoru`: etiket + sabit şablonlu tek cümle + tek grafik + tek
 * eylem). Sayılar Go'nun `getCompanyStats`'ından; cümle yalnız onları yerleştirir, karşılaştırma ya da oran üretmez.
 * Kişi sayıları gizlilik kuralıyla (`sayi.ts`: "en az N", "yaklaşık N", "10’dan az"). `kapsam` verilirse (Sonuçlar)
 * kartın demografik filtreden etkilenip etkilenmediği rozetle yazılır. Kimlikler `on` önekiyle sayfada benzersiz.
 */

const N = (chunks: ReactNode) => <Vurgu>{chunks}</Vurgu>;

export type KartOrtak = {
  on: string;
  /** Sonuçlar sayfasında kapsam rozeti: `true` filtre uygulanır, `false` uygulanmaz; ana sayfada yok. */
  kapsam?: boolean;
  /** Eylem bağlantısı; verilmezse eylem yok. */
  href?: string;
};

function Kapsam({ uygulanir }: { uygulanir: boolean | undefined }) {
  const t = useTranslations('company.insights.kapsam');
  if (uygulanir === undefined) return null;
  return <KapsamRozeti>{t(uygulanir ? 'uygulanir' : 'uygulanmaz')}</KapsamRozeti>;
}

function Eylem({
  href,
  children,
  birincil = false,
  kapali = false,
}: {
  href: string | undefined;
  children: ReactNode;
  birincil?: boolean;
  kapali?: boolean;
}) {
  if (!href) return null;
  const variant = birincil ? 'default' : 'secondary';
  if (kapali) {
    return (
      <Button variant={variant} disabled>
        {children}
      </Button>
    );
  }
  return (
    <Link href={href} className={buttonVariants({ variant })}>
      {children}
    </Link>
  );
}

/** Yapılacaklar (`getOrgHomeSummary.todos`): sayısı 0 olan satır gizli, `more` → "+". Satır yoksa tek cümle. */
export function YapilacaklarKarti({
  on,
  todos,
  hrefs,
  askida = false,
}: {
  on: string;
  todos: readonly HomeTodoDTO[];
  hrefs: Record<CompanyTodoKey, string | undefined>;
  askida?: boolean;
}) {
  const t = useTranslations('company.insights.yapilacak');
  const format = useFormatter();
  const id = `${on}-kart-yapilacak`;
  const satirlar = visibleTodos(todos);
  if (satirlar.length === 0) {
    return (
      <YalinKart aria-labelledby={id}>
        <KartEtiketi>{t('etiket')}</KartEtiketi>
        <h2 id={id} className={cumleSinifi}>
          {t('bos')}
        </h2>
      </YalinKart>
    );
  }
  const SIMGE = { orders_awaiting_payment: WalletIcon, deliveries_to_confirm: ClipboardCheckIcon };
  return (
    <YalinKart aria-labelledby={id}>
      <KartEtiketi>{t('etiket')}</KartEtiketi>
      <h2 id={id} className="sr-only">
        {t('etiket')}
      </h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {satirlar.map((todo) => {
          const Simge = SIMGE[todo.key];
          const sayi = `${format.number(todo.count)}${todo.more ? '+' : ''}`;
          return (
            <li
              key={todo.key}
              className="flex flex-wrap items-center gap-4 py-4 sm:flex-nowrap [&+&]:border-t"
            >
              <span
                aria-hidden="true"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-primary"
              >
                <Simge className="size-4" />
              </span>
              <span className="min-w-0 flex-1 basis-[calc(100%-48px)] text-xl leading-7 font-bold tracking-[-0.015em] sm:basis-auto">
                {t.rich(todo.key, { sayi, n: N })}
              </span>
              <Eylem href={hrefs[todo.key]} kapali={askida && todo.key === 'deliveries_to_confirm'}>
                {t(`eylem.${todo.key}`)}
              </Eylem>
            </li>
          );
        })}
      </ul>
    </YalinKart>
  );
}

export type OlcumHrefleri = {
  /** "Tüm sonuçlar" (Sonuçlar sayfası). */
  sonuclar: string;
  duyurular: string;
  duyuruYaz: string;
  talepler: string;
  /** Siparişler; yalnız yönetici ipucunda (işe alım rolü siparişleri görmez). */
  siparisler?: string;
};

/**
 * "Son 30 günde" (koro-design#3 A18; prototip `genel-bakis.html` `p2-olcum`, `koro-kpi`): `getOrgHomeSummary.metrics`'in
 * şirket ölçüleri kutu kutu; her kutuda ad + ⓘ tanım (JS'siz `<details>`) + sayı + ilgili sayfaya bağlantı. Sayı
 * Go'dan, biçimi `format`'tan (`metrikSayisi`); `value: null` → "veri yok" + kısa neden. Değişim rozeti yok
 * (sözleşmede önceki dönem yok). Ölçü yoksa kart yok (çağıran da `metrics` gelmediğinde çizmez).
 */
export function OlcumKarti({
  on,
  metrics,
  hrefs,
}: {
  on: string;
  metrics: readonly (HomeMetricDTO & { key: CompanyMetricKey })[];
  hrefs: OlcumHrefleri;
}) {
  const t = useTranslations('company.insights.olcum');
  const id = `${on}-kart-olcum`;
  if (metrics.length === 0) return null;
  const baglanti = (metric: HomeMetricDTO & { key: CompanyMetricKey }) => {
    switch (metric.key) {
      case 'posts_published':
        return metric.value === 0
          ? { href: hrefs.duyuruYaz, ad: t('eylem.duyuruYaz') }
          : { href: hrefs.duyurular, ad: t('eylem.duyurular') };
      case 'contact_requests_sent':
      case 'contact_acceptance_rate':
        return { href: hrefs.talepler, ad: t('eylem.talepler') };
      case 'orders_placed':
        return hrefs.siparisler ? { href: hrefs.siparisler, ad: t('eylem.siparisler') } : null;
    }
  };
  return (
    <YalinKart aria-labelledby={id} className="gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={id} className="m-0 panel-govde-kucuk font-semibold text-muted-foreground">
          {t('etiket')}
        </h2>
        <Link
          href={hrefs.sonuclar}
          className="inline-flex min-h-11 items-center gap-1 rounded-sm text-sm font-semibold text-primary no-underline hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-8"
        >
          {t('tumu')}
          <ChevronRightIcon aria-hidden="true" className="size-4" />
        </Link>
      </div>
      <div className="relative grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {metrics.map((metric) => {
          const sayi = metrikSayisi(metric);
          const veriYok = sayi.tur === 'veriYok';
          const ad = t(`ad.${metric.key}`);
          const git = veriYok ? null : baglanti(metric);
          return (
            <section
              key={metric.key}
              aria-labelledby={`${id}-${metric.key}`}
              className="m-0 flex flex-col gap-2 rounded-2xl bg-muted px-4 pt-4 pb-5 sm:relative sm:px-5"
            >
              <div className="flex items-start justify-between sm:gap-2">
                <h3
                  id={`${id}-${metric.key}`}
                  className="m-0 min-w-0 pt-1.5 panel-govde-kucuk font-medium hyphens-auto text-muted-foreground"
                >
                  {ad}
                </h3>
                {/* Tanım dar ekranda ızgaranın, 640 px ve üstünde kendi kartının genişliğine yaslanır: ekrandan taşmaz. */}
                <details className="shrink-0">
                  <summary
                    aria-label={t('tanimDugme', { ad })}
                    className="-mt-0.5 -mr-3 -ml-2 inline-flex size-11 cursor-pointer list-none items-center justify-center rounded-full text-muted-foreground hover:bg-card hover:text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:size-8 [&::-webkit-details-marker]:hidden"
                  >
                    <InfoIcon aria-hidden="true" className="size-4" />
                  </summary>
                  <p className="absolute inset-x-0 z-30 m-0 rounded-xl bg-card p-3 panel-govde-kucuk text-foreground shadow-katman ring-1 ring-border ring-inset sm:inset-x-2">
                    {t(`tanim.${metric.key}`)}
                  </p>
                </details>
              </div>
              <p
                className={cn(
                  'm-0',
                  veriYok
                    ? 'text-xl leading-[34px] font-semibold tracking-[-0.01em] text-muted-foreground'
                    : 'panel-sayi',
                )}
              >
                <SayiMetni sayi={sayi} />
              </p>
              {veriYok ? (
                // Sayısı boş olabilen tek şirket ölçüsü oran (`HomeMetricDTO.value`: bütünü olmayan oran).
                metric.key === 'contact_acceptance_rate' ? (
                  <p className="m-0 panel-govde-kucuk text-muted-foreground">{t('veriYok.oran')}</p>
                ) : null
              ) : git ? (
                <p className="m-0 panel-govde-kucuk">
                  <Link
                    href={git.href}
                    className="inline-flex min-h-11 items-center rounded-sm font-semibold text-primary no-underline hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring lg:min-h-8"
                  >
                    {git.ad}
                  </Link>
                </p>
              ) : null}
            </section>
          );
        })}
      </div>
      <Ikincil>{t('not')}</Ikincil>
    </YalinKart>
  );
}

/** Sponsorluk teslimleri: onayını bekleyen kalem + teslim durumlarının bölümlü çubuğu. */
export function TeslimKarti({
  on,
  kapsam,
  href,
  stats,
  askida = false,
}: KartOrtak & { stats: CompanyStats; askida?: boolean }) {
  const t = useTranslations('company.insights');
  const s = stats.sponsorship;
  const pending = s.awaiting_delivery;
  const confirm = s.awaiting_confirmation > 0;
  const includesClosed =
    countOf(s.by_fulfillment, 'pending') > pending ||
    countOf(s.by_fulfillment, 'marked') > s.awaiting_confirmation;
  return (
    <IcgoruKarti
      id={`${on}-kart-teslim`}
      etiket={t('teslim.etiket')}
      cumle={
        confirm ? t.rich('teslim.cumle', { sayi: s.awaiting_confirmation, n: N }) : t('teslim.bos')
      }
      kapsam={<Kapsam uygulanir={kapsam} />}
      eylem={
        href && (confirm || pending > 0) ? (
          <div className="flex flex-wrap gap-2">
            {confirm ? (
              <Eylem href={deliveryHref(href, 'marked', stats.range)} birincil kapali={askida}>
                {t('teslim.eylem')}
              </Eylem>
            ) : null}
            {pending > 0 ? (
              <Eylem href={deliveryHref(href, 'pending', stats.range)}>
                {t('teslim.bekleyen', { count: pending })}
              </Eylem>
            ) : null}
          </div>
        ) : null
      }
    >
      <Bolumlu
        etiket={t('teslim.grafik')}
        palet="teslim"
        tablo={{ ad: t('teslim.tablo'), deger: t('sayi') }}
        parcalar={ordered(s.by_fulfillment, FULFILLMENT_ORDER).map((p) => ({
          anahtar: p.key,
          ad: t(`teslimDurumu.${p.key}`),
          deger: p.count,
        }))}
      />
      {includesClosed ? <Ikincil>{t('teslim.kapali')}</Ikincil> : null}
    </IcgoruKarti>
  );
}

/** Bildirim gönderimleri: hedeflenen → ulaşan ("en az N"); Sonuçlar'da ayrıca durum çubukları. */
export function GonderimKarti({
  on,
  kapsam,
  href,
  stats,
  durumlar = false,
}: KartOrtak & { stats: CompanyStats; durumlar?: boolean }) {
  const t = useTranslations('company.insights');
  const d = stats.dispatches;
  const ulasan = ulasilanKitle(d.sent);
  return (
    <IcgoruKarti
      id={`${on}-kart-gonderim`}
      etiket={t('gonderim.etiket')}
      cumle={t.rich('gonderim.cumle', {
        sayi: () => (
          <Vurgu>
            <SayiMetni sayi={ulasan} />
          </Vurgu>
        ),
      })}
      kapsam={<Kapsam uygulanir={kapsam} />}
      eylem={<Eylem href={href}>{t('gonderim.eylem')}</Eylem>}
    >
      <Basamak
        baslik={t('gonderim.grafik')}
        baslikGizli
        tablo={{ ad: t('gonderim.adim'), deger: t('gonderim.kisi') }}
        adimlar={[
          { anahtar: 'eligible', ad: t('gonderim.hedeflenen'), deger: ulasilanKitle(d.eligible) },
          { anahtar: 'sent', ad: t('gonderim.ulasan'), deger: ulasan },
        ]}
      />
      {durumlar ? (
        <div className="border-t pt-4">
          <CubukListesi
            baslik={t('gonderim.durumlar')}
            baslikGizli
            tablo={{ ad: t('durum'), deger: t('sayi') }}
            satirlar={ordered(d.by_status, DISPATCH_ORDER).map((s) => ({
              anahtar: s.key,
              ad:
                s.key === 'failed' ? (
                  <>
                    <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
                    {t(`gonderimDurumu.${s.key}`)}
                  </>
                ) : (
                  t(`gonderimDurumu.${s.key}`)
                ),
              deger: tamSayi(s.count),
            }))}
          />
        </div>
      ) : null}
      <Ikincil>{t('gonderim.gizlilik')}</Ikincil>
    </IcgoruKarti>
  );
}

/** Duyuru erişimi: yayımlanan, hedefli, beğeni, kaydetme (kesin sayılar). */
export function DuyuruKarti({ on, kapsam, href, stats }: KartOrtak & { stats: CompanyStats }) {
  const t = useTranslations('company.insights.duyuru');
  const format = useFormatter();
  const p = stats.posts;
  return (
    <IcgoruKarti
      id={`${on}-kart-duyuru`}
      etiket={t('etiket')}
      cumle={t.rich('cumle', {
        published: format.number(p.published),
        targeted: format.number(p.targeted),
        n: N,
      })}
      kapsam={<Kapsam uygulanir={kapsam} />}
      eylem={<Eylem href={href}>{t('eylem')}</Eylem>}
    >
      <IstatKutulari
        className="grid-cols-2"
        ogeler={[
          { anahtar: 'published', ad: t('yayimlanan'), deger: format.number(p.published) },
          { anahtar: 'targeted', ad: t('hedefli'), deger: format.number(p.targeted) },
          { anahtar: 'likes', ad: t('begeni'), deger: format.number(p.likes) },
          { anahtar: 'saves', ad: t('kaydetme'), deger: format.number(p.saves) },
        ]}
      />
    </IcgoruKarti>
  );
}

/** İletişim talepleri: kabul oranı (Go'nun; `null` → veri yok cümlesi) + durumların bölümlü çubuğu + tanım. */
export function TalepKarti({ on, kapsam, href, stats }: KartOrtak & { stats: CompanyStats }) {
  const t = useTranslations('company.insights');
  const c = stats.contact_requests;
  return (
    <IcgoruKarti
      id={`${on}-kart-talep`}
      etiket={t('talep.etiket')}
      cumle={
        c.acceptance_rate === null
          ? t('talep.oranYok')
          : t.rich('talep.cumle', {
              sayi: () => (
                <Vurgu>
                  <SayiMetni sayi={{ tur: 'oran', deger: c.acceptance_rate! }} />
                </Vurgu>
              ),
            })
      }
      kapsam={<Kapsam uygulanir={kapsam} />}
      eylem={<Eylem href={href}>{t('talep.eylem')}</Eylem>}
    >
      <Bolumlu
        etiket={t('talep.grafik')}
        palet="talep"
        tablo={{ ad: t('durum'), deger: t('sayi') }}
        parcalar={ordered(c.by_status, CONTACT_ORDER).map((s) => ({
          anahtar: s.key,
          ad: t(`talepDurumu.${s.key}`),
          deger: s.count,
        }))}
      />
      <details className="group -mt-4">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 panel-govde-kucuk text-muted-foreground lg:min-h-8 [&::-webkit-details-marker]:hidden">
          {t('talep.tanimSoru')}
          <InfoIcon aria-hidden="true" className="size-4 text-foreground" />
        </summary>
        <Ikincil>{t('talep.tanim')}</Ikincil>
      </details>
    </IcgoruKarti>
  );
}

/** Kitleler: etkin kitle sayısı + en büyüğünün tahmini; kitle büyüklükleri (eşik altı taralı). */
export function KitleKarti({ on, kapsam, href, stats }: KartOrtak & { stats: CompanyStats }) {
  const t = useTranslations('company.insights.kitle');
  const format = useFormatter();
  const a = stats.audience;
  const [enBuyuk] = a.segments;
  const active = format.number(a.active_segments);
  return (
    <IcgoruKarti
      id={`${on}-kart-kitle`}
      etiket={t('etiket')}
      cumle={
        enBuyuk
          ? t.rich(a.active_segments === 1 ? 'tek' : 'cumle', {
              active,
              n: N,
              sayi: () => (
                <Vurgu>
                  <SayiMetni sayi={kitleTahmini(enBuyuk.estimate)} />
                </Vurgu>
              ),
            })
          : t.rich('cumleBos', { active, n: N })
      }
      kapsam={<Kapsam uygulanir={kapsam} />}
      eylem={<Eylem href={href}>{t('eylem')}</Eylem>}
    >
      {a.segments.length > 1 ? (
        <CubukListesi
          baslik={t('grafik')}
          baslikGizli
          tablo={{ ad: t('tablo'), deger: t('tahmin') }}
          satirlar={a.segments.map((s) => ({
            anahtar: s.segment_id,
            ad: s.name,
            deger: kitleTahmini(s.estimate),
          }))}
        />
      ) : enBuyuk ? (
        <Ikincil>
          {enBuyuk.name}
          {enBuyuk.counted_at ? (
            <>
              {' · '}
              <time dateTime={enBuyuk.counted_at}>
                {format.dateTime(new Date(enBuyuk.counted_at), {
                  dateStyle: 'medium',
                  timeZone: 'Europe/Istanbul',
                })}
              </time>
            </>
          ) : null}
        </Ikincil>
      ) : null}
    </IcgoruKarti>
  );
}

/** Paket hakların: hedefli gönderi hakkından kalan + hak ölçerleri. Hak yoksa kart yok. */
export function PaketKarti({ on, kapsam, href, stats }: KartOrtak & { stats: CompanyStats }) {
  const t = useTranslations('company.insights');
  const format = useFormatter();
  const hak = headlineFeature(stats);
  if (!hak) return null;
  return (
    <IcgoruKarti
      id={`${on}-kart-paket`}
      etiket={t('paket.etiket')}
      cumle={t.rich('paket.cumle', {
        ozellik: t(`ozellik.${hak.feature}`),
        kalan: format.number(hak.remaining),
        n: N,
      })}
      kapsam={<Kapsam uygulanir={kapsam} />}
      eylem={<Eylem href={href}>{t('paket.eylem')}</Eylem>}
    >
      <OlcerListesi
        baslik={t('paket.grafik')}
        baslikGizli
        tablo={{ ad: t('paket.tablo') }}
        olcerler={stats.package.map((u) => ({
          anahtar: u.feature,
          ad: t(`ozellik.${u.feature}`),
          kullanilan: u.used,
          toplam: u.total,
          kalan: u.remaining,
          ...(u.access_until ? { bitis: u.access_until } : {}),
        }))}
      />
    </IcgoruKarti>
  );
}

/** Filtre sonucu yok (Sonuçlar `filtre-bos`): kartın adı + kapsam + "Bu filtreyle kayıt yok." + Filtreleri temizle. */
export function FiltreBosKarti({
  on,
  ad,
  etiket,
  temizle,
}: {
  on: string;
  ad: string;
  etiket: string;
  temizle: string;
}) {
  const t = useTranslations('company.insights');
  const id = `${on}-kart-${ad}`;
  return (
    <YalinKart aria-labelledby={id} className="gap-4">
      <div className="flex flex-col items-start gap-3">
        <KartEtiketi>{etiket}</KartEtiketi>
        <h2 id={id} className="sr-only">
          {etiket}
        </h2>
        <Kapsam uygulanir />
      </div>
      <BosDurum
        kind="no-results"
        title={t('sonuclar.filtreBos')}
        description={t('sonuclar.filtreBosMetin')}
        action={
          <Link href={temizle} className={buttonVariants()}>
            {t('sonuclar.temizle')}
          </Link>
        }
      />
    </YalinKart>
  );
}

/** Boş akış (prototip `bosAkis`): "Henüz gösterecek bir içgörü yok." + Duyuru yaz; incelemede düğme kapalı + neden. */
export function IcgoruBos({
  on,
  yazHref,
  incelemede = false,
}: {
  on: string;
  yazHref: string;
  incelemede?: boolean;
}) {
  const t = useTranslations('company.insights');
  const neden = `${on}-neden`;
  return (
    <YalinKart>
      <BosDurum
        kind="start"
        title={t('bos.baslik')}
        description={t('bos.metin')}
        action={
          incelemede ? undefined : (
            <Link href={yazHref} className={buttonVariants()}>
              {t('bos.eylem')}
            </Link>
          )
        }
      />
      {incelemede ? (
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button type="button" disabled aria-describedby={neden} className={cn(buttonVariants())}>
            {t('bos.eylem')}
          </button>
          <Ikincil id={neden}>{t('onay.neden')}</Ikincil>
        </div>
      ) : null}
    </YalinKart>
  );
}
