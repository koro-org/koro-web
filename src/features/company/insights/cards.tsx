import { CircleAlertIcon, ClipboardCheckIcon, InfoIcon, WalletIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { Basamak } from '@/components/koro/grafik/basamak';
import { Bolumlu } from '@/components/koro/grafik/bolumlu';
import { CubukListesi } from '@/components/koro/grafik/cubuk-listesi';
import { OlcerListesi } from '@/components/koro/grafik/olcer';
import { kitleTahmini, tamSayi, ulasilanKitle } from '@/components/koro/grafik/sayi';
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
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import type { CompanyStats, HomeTodoDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

import {
  CONTACT_ORDER,
  type CompanyTodoKey,
  DISPATCH_ORDER,
  FULFILLMENT_ORDER,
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
}: {
  href: string | undefined;
  children: ReactNode;
  birincil?: boolean;
}) {
  if (!href) return null;
  return (
    <Link href={href} className={buttonVariants({ variant: birincil ? 'default' : 'secondary' })}>
      {children}
    </Link>
  );
}

/** Yapılacaklar (`getOrgHomeSummary.todos`): sayısı 0 olan satır gizli, `more` → "+". Satır yoksa tek cümle. */
export function YapilacaklarKarti({
  on,
  todos,
  hrefs,
}: {
  on: string;
  todos: readonly HomeTodoDTO[];
  hrefs: Record<CompanyTodoKey, string>;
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
              <Link href={hrefs[todo.key]} className={buttonVariants({ variant: 'secondary' })}>
                {t(`eylem.${todo.key}`)}
              </Link>
            </li>
          );
        })}
      </ul>
    </YalinKart>
  );
}

/** Sponsorluk teslimleri: onayını bekleyen kalem + teslim durumlarının bölümlü çubuğu. */
export function TeslimKarti({ on, kapsam, href, stats }: KartOrtak & { stats: CompanyStats }) {
  const t = useTranslations('company.insights');
  const format = useFormatter();
  const s = stats.sponsorship;
  return (
    <IcgoruKarti
      id={`${on}-kart-teslim`}
      etiket={t('teslim.etiket')}
      cumle={t.rich('teslim.cumle', { sayi: format.number(s.awaiting_confirmation), n: N })}
      kapsam={<Kapsam uygulanir={kapsam} />}
      eylem={
        <Eylem href={href} birincil>
          {t('teslim.eylem')}
        </Eylem>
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
      <details className="group flex flex-col gap-2">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 panel-govde-kucuk text-muted-foreground lg:min-h-8 [&::-webkit-details-marker]:hidden">
          {t('talep.tanimSoru')}
          <InfoIcon aria-label={t('talep.tanimDugme')} className="size-4 text-foreground" />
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
          ? t.rich('cumle', {
              active,
              n: N,
              sayi: () => (
                <Vurgu>
                  <SayiMetni sayi={kitleTahmini(enBuyuk.estimate)} birim="ogrenci" />
                </Vurgu>
              ),
            })
          : t.rich('cumleBos', { active, n: N })
      }
      kapsam={<Kapsam uygulanir={kapsam} />}
      eylem={<Eylem href={href}>{t('eylem')}</Eylem>}
    >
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
