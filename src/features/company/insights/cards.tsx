import { CircleAlertIcon, InfoIcon } from 'lucide-react';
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
  IcgoruKarti,
  Ikincil,
  IstatKutulari,
  KapsamRozeti,
  KartEtiketi,
  Vurgu,
  YalinKart,
} from '@/components/koro/panel/panel-p2';
import { Button, buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import type { CompanyStats } from '@/lib/api/generated/model';

import { CONTACT_ORDER, DISPATCH_ORDER, headlineFeature, ordered } from './model';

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
