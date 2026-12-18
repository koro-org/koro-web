import { CheckIcon, MinusIcon, TriangleAlertIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { BolumluCubuk, Bolumlu } from '@/components/koro/grafik/bolumlu';
import { esikAltiDokusu } from '@/components/koro/grafik/grafik';
import { ESIK_ALTI_ORANI, oranSinifi } from '@/components/koro/grafik/oran';
import { kitleTahmini } from '@/components/koro/grafik/sayi';
import { SayiMetni } from '@/components/koro/grafik/sayi-metni';
import {
  DurumCipi,
  type DurumTonu,
  Ikincil,
  IstatKutulari,
  KapsamRozeti,
  Vurgu,
} from '@/components/koro/panel/panel-p2';
import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { buttonVariants } from '@/components/ui/button';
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
import { Link } from '@/i18n/navigation';
import type { CompanySponsorshipDTO, SponsoredEventDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

import { FULFILLMENT_ORDER, ordered } from './model';
import { EtkinlikYanPaneli, SponsorGorunum } from './sponsorship-view';

/**
 * Sponsorluk sonuçları (WEB-113; prototip P2 `sonuclar.html` §4.21, BE-189 `getCompanyStats.sponsorship`): özet sayılar,
 * etkinlik başına sonuç kartları ya da tablo (+ satırdan yan panel). Teslim, kanıt ve sipariş durumu Go'nun; katılım
 * yuvarlanmış tahmin ("yaklaşık N", eşik altı "10’dan az" taralı); tutar ve kişi yok. "Siparişleri gör" yalnız yönetici
 * ipucunda (`admin`; satın alma ekranı, recruiter görmez) ve o etkinliğin siparişlerine (`?etkinlik=`, BE-199) gider.
 */

const ZAMAN = 'Europe/Istanbul';

const SIPARIS_TONU: Partial<Record<string, DurumTonu>> = {
  awaiting_payment: 'uyari',
  in_fulfilment: 'vurgu',
  completed: 'basari',
};

function useEtiket() {
  const t = useTranslations('company.insights');
  return {
    t,
    etkinlikAdi: (ev: SponsoredEventDTO) => ev.title || t('sponsor.okunamadi'),
  };
}

function EtkinlikDurumu({ ev }: { ev: SponsoredEventDTO }) {
  const t = useTranslations('company.insights.etkinlikDurumu');
  if (ev.held || ev.status === 'completed')
    return <DurumCipi ton="basari">{t('completed')}</DurumCipi>;
  if (!ev.status) return null;
  return <DurumCipi>{t(ev.status)}</DurumCipi>;
}

function SiparisDurumu({ ev }: { ev: SponsoredEventDTO }) {
  const t = useTranslations('company.insights.siparisDurumu');
  const [ilk] = ev.order_statuses;
  if (!ilk) return null;
  const ad = t.has(ilk.key as never) ? t(ilk.key as never) : ilk.key;
  return <DurumCipi ton={SIPARIS_TONU[ilk.key] ?? 'notr'}>{ad}</DurumCipi>;
}

function Kanit({ ev }: { ev: SponsoredEventDTO }) {
  const t = useTranslations('company.insights.sponsor');
  const satir = 'inline-flex items-center gap-1.5 text-[13px] font-semibold';
  if (!ev.has_evidence) {
    return (
      <span className={cn(satir, 'text-muted-foreground')}>
        <MinusIcon aria-hidden="true" className="size-4" />
        {t('yok')}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col gap-0.5">
      <span className={cn(satir, 'text-success')}>
        <CheckIcon aria-hidden="true" className="size-4" />
        {t('var')}
      </span>
      {ev.evidence_rejected > 0 ? (
        <span className={cn(satir, 'text-destructive')}>
          <TriangleAlertIcon aria-hidden="true" className="size-4" />
          {t('reddedildi', { count: ev.evidence_rejected })}
        </span>
      ) : null}
    </span>
  );
}

/** Katılım (`p1-katilim`): "Kayıt yaklaşık N · giriş yaklaşık N" + ince ölçer; yoksa "—" + neden. */
function Katilim({ ev, genis = false }: { ev: SponsoredEventDTO; genis?: boolean }) {
  const t = useTranslations('company.insights.sponsor');
  const p = ev.participation;
  if (!p) {
    return (
      <span className="flex flex-col gap-1.5 text-[13px] leading-[18px]">
        <span aria-hidden="true">—</span>
        <span className="text-muted-foreground">{ev.held ? t('veriYok') : t('yapilmadi')}</span>
      </span>
    );
  }
  const kayit = kitleTahmini(p.registered);
  const giris = kitleTahmini(p.checked_in);
  const oran =
    kayit.tur === 'yaklasik' && giris.tur === 'yaklasik'
      ? oranSinifi(giris.deger, kayit.deger)
      : ESIK_ALTI_ORANI;
  const esik = oran === ESIK_ALTI_ORANI;
  return (
    <span className="flex min-w-36 flex-col gap-1.5 text-[13px] leading-[18px]">
      <span>
        {t.rich('katilim', {
          kayit: () => <SayiMetni sayi={kayit} />,
          giris: () => <SayiMetni sayi={giris} />,
        })}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'block w-full overflow-hidden bg-border',
          genis ? 'h-2 rounded' : 'h-1 max-w-40 rounded-xs',
        )}
      >
        <span
          className={cn(
            'block h-full w-(--oran) rounded-[inherit]',
            esik ? esikAltiDokusu : 'bg-(--veri-tek)',
            oran,
          )}
        />
      </span>
    </span>
  );
}

function SiparisBaglantisi({
  ev,
  orders,
  sinif,
}: {
  ev: SponsoredEventDTO;
  orders: string;
  sinif?: string;
}) {
  const { t, etkinlikAdi } = useEtiket();
  return (
    <Link
      href={`${orders}?${EVENT_PARAM}=${ev.event_id}`}
      aria-label={t('sponsor.siparisleriGorEtiket', { title: etkinlikAdi(ev) })}
      className={sinif ?? buttonVariants({ variant: 'secondary' })}
    >
      {t('sponsor.siparisleriGor')}
    </Link>
  );
}

function teslimParcalari(
  ev: SponsoredEventDTO,
  ad: (key: (typeof FULFILLMENT_ORDER)[number]) => string,
) {
  return ordered(ev.by_fulfillment, FULFILLMENT_ORDER).map((p) => ({
    anahtar: p.key,
    ad: ad(p.key),
    deger: p.count,
  }));
}

/** Etkinlik başına sonuç kartı (`p2-sonuc`). */
function SonucKarti({
  ev,
  orders,
  admin,
}: {
  ev: SponsoredEventDTO;
  orders: string;
  admin: boolean;
}) {
  const { t, etkinlikAdi } = useEtiket();
  const format = useFormatter();
  const id = `sonuc-${ev.event_id}`;
  const p = ev.participation;
  const N = (chunks: ReactNode) => <Vurgu>{chunks}</Vurgu>;
  const alt = [
    ev.organizer_name,
    ev.starts_at
      ? format.dateTime(new Date(ev.starts_at), { dateStyle: 'long', timeZone: ZAMAN })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <article
      aria-labelledby={id}
      className="flex flex-col gap-5 rounded-2xl bg-card p-5 ring-1 ring-border ring-inset lg:px-8 lg:pt-5 lg:pb-4"
    >
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:flex-nowrap">
        {ev.starts_at ? <TakvimYapragi date={ev.starts_at} timeZone={ZAMAN} size="xs" /> : null}
        <div className="min-w-0 flex-1 basis-[calc(100%-64px)] sm:basis-auto">
          <h3 id={id} className="m-0 panel-baslik-2">
            {etkinlikAdi(ev)}
          </h3>
          <Ikincil>{alt}</Ikincil>
        </div>
        <EtkinlikDurumu ev={ev} />
      </header>
      <div className="grid grid-cols-1 gap-5 border-t pt-5 lg:grid-cols-2 lg:gap-8">
        <div className="flex min-w-0 flex-col gap-3">
          <p className="m-0 text-base leading-6 font-bold">
            {t.rich('sponsor.teslimCumle', {
              delivered: format.number(ev.delivered),
              lines: format.number(ev.lines),
              n: N,
            })}
          </p>
          <Bolumlu
            etiket={t('teslim.grafik')}
            palet="teslim"
            olcu="orta"
            tablo={{ ad: t('teslim.tablo'), deger: t('sayi') }}
            parcalar={teslimParcalari(ev, (k) => t(`teslimDurumu.${k}`))}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <p className="m-0 text-base leading-6 font-bold">
            {p
              ? t.rich('sponsor.girisCumle', {
                  sayi: () => (
                    <Vurgu>
                      <SayiMetni sayi={kitleTahmini(p.checked_in)} />
                    </Vurgu>
                  ),
                })
              : t('sponsor.katilimYok')}
          </p>
          <Katilim ev={ev} genis />
        </div>
      </div>
      <footer className="flex flex-wrap items-center gap-x-5 gap-y-3 border-t pt-4">
        <span className="inline-flex items-center gap-2">
          <span className="panel-govde-kucuk text-muted-foreground">{t('sponsor.kanit')}</span>
          <Kanit ev={ev} />
        </span>
        <SiparisDurumu ev={ev} />
        {admin ? (
          <span className="ml-auto">
            <SiparisBaglantisi ev={ev} orders={orders} />
          </span>
        ) : null}
      </footer>
    </article>
  );
}

function TeslimHucresi({ ev }: { ev: SponsoredEventDTO }) {
  const t = useTranslations('company.insights');
  return (
    <span className="flex min-w-32 flex-col gap-1.5">
      <BolumluCubuk
        etiket={t('teslim.grafik')}
        palet="teslim"
        olcu="ince"
        parcalar={teslimParcalari(ev, (k) => t(`teslimDurumu.${k}`))}
      />
      <span className="panel-govde-kucuk text-muted-foreground">
        {t('sponsor.teslimMetni', { delivered: ev.delivered, lines: ev.lines })}
      </span>
    </span>
  );
}

/** Yan panelin tanım satırı (`p1-yan__liste`). */
function YanSatir({ ad, children }: { ad: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[112px_minmax(0,1fr)] gap-3 border-b py-3">
      <dt className="panel-govde-kucuk font-normal text-muted-foreground">{ad}</dt>
      <dd className="m-0 flex flex-col items-start gap-1">{children}</dd>
    </div>
  );
}

function YanPanel({
  ev,
  orders,
  admin,
}: {
  ev: SponsoredEventDTO;
  orders: string;
  admin: boolean;
}) {
  const { t, etkinlikAdi } = useEtiket();
  const format = useFormatter();
  const teslim = teslimParcalari(ev, (k) => t(`teslimDurumu.${k}`)).filter((p) => p.deger > 0);
  const tSiparis = (key: string) =>
    t.has(`siparisDurumu.${key}` as never) ? t(`siparisDurumu.${key}` as never) : key;
  return (
    <EtkinlikYanPaneli
      ad={etkinlikAdi(ev)}
      altBaslik={ev.organizer_name}
      takvim={
        ev.starts_at ? <TakvimYapragi date={ev.starts_at} timeZone={ZAMAN} size="sm" /> : null
      }
      kapat={t('sponsor.yan.kapat')}
      eylem={
        admin ? <SiparisBaglantisi ev={ev} orders={orders} sinif={buttonVariants()} /> : undefined
      }
    >
      <dl className="m-0">
        <YanSatir ad={t('sponsor.yan.tarih')}>
          {ev.starts_at
            ? format.dateTime(new Date(ev.starts_at), { dateStyle: 'long', timeZone: ZAMAN })
            : '—'}
        </YanSatir>
        <YanSatir ad={t('sponsor.yan.durum')}>
          <EtkinlikDurumu ev={ev} />
        </YanSatir>
        <YanSatir ad={t('sponsor.yan.siparis')}>
          {ev.order_statuses
            .map((s) => `${tSiparis(s.key)} ${format.number(s.count)}`)
            .join(', ') || '—'}
        </YanSatir>
        <YanSatir ad={t('sponsor.yan.teslim')}>
          {teslim.length > 0 ? (
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {teslim.map((p) => (
                <li key={p.anahtar}>
                  {p.ad} <strong className="tabular-nums">{format.number(p.deger)}</strong>
                </li>
              ))}
            </ul>
          ) : (
            '—'
          )}
          <Ikincil>
            {t('sponsor.teslimMetni', { delivered: ev.delivered, lines: ev.lines })}
          </Ikincil>
        </YanSatir>
        <YanSatir ad={t('sponsor.yan.kanit')}>
          <Kanit ev={ev} />
          {ev.has_evidence ? (
            <Ikincil>{t('sponsor.dosya', { count: ev.evidence_attached })}</Ikincil>
          ) : null}
        </YanSatir>
        <YanSatir ad={t('sponsor.yan.katilim')}>
          <Katilim ev={ev} />
        </YanSatir>
      </dl>
    </EtkinlikYanPaneli>
  );
}

function SonucTablosu({
  events,
  orders,
  admin,
}: {
  events: readonly SponsoredEventDTO[];
  orders: string;
  admin: boolean;
}) {
  const { t } = useEtiket();
  const s = 'sponsor.sutun' as const;
  return (
    <>
      <ul
        aria-label={t('sponsor.gosterge')}
        className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 panel-govde-kucuk text-muted-foreground"
      >
        {FULFILLMENT_ORDER.map((key, i) => (
          <li key={key} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={cn(
                'inline-block size-2.5 rounded-[3px]',
                [
                  'bg-(--sirali-2)',
                  'bg-(--sirali-3)',
                  'bg-(--sirali-4)',
                  'bg-(--veri-2)',
                  'bg-(--veri-5)',
                ][i],
              )}
            />
            {t(`teslimDurumu.${key}`)}
          </li>
        ))}
      </ul>
      <Table>
        <TableCaption className="sr-only">{t('sponsor.baslik')}</TableCaption>
        <TableHead>
          <tr>
            <TableHeader scope="col">{t(`${s}.etkinlik`)}</TableHeader>
            <TableHeader scope="col">{t(`${s}.durum`)}</TableHeader>
            <TableHeader scope="col">{t(`${s}.teslim`)}</TableHeader>
            <TableHeader scope="col">{t(`${s}.katilim`)}</TableHeader>
            <TableHeader scope="col">{t(`${s}.kanit`)}</TableHeader>
            {admin ? (
              <TableHeader scope="col">
                <span className="sr-only">{t('sponsor.siparisleriGor')}</span>
              </TableHeader>
            ) : null}
          </tr>
        </TableHead>
        <TableBody>
          {events.map((ev) => (
            <TableRow key={ev.event_id}>
              <TableRowHeader>
                <span className="flex min-w-52 items-center gap-3">
                  {ev.starts_at ? (
                    <TakvimYapragi date={ev.starts_at} timeZone={ZAMAN} size="sm" />
                  ) : null}
                  <span className="flex min-w-0 flex-col">
                    <YanPanel ev={ev} orders={orders} admin={admin} />
                    <span className="panel-govde-kucuk font-normal text-muted-foreground">
                      {ev.organizer_name}
                    </span>
                  </span>
                </span>
              </TableRowHeader>
              <TableCell label={t(`${s}.durum`)}>
                <span className="inline-flex flex-col items-start gap-1.5">
                  <EtkinlikDurumu ev={ev} />
                  <SiparisDurumu ev={ev} />
                </span>
              </TableCell>
              <TableCell label={t(`${s}.teslim`)}>
                <TeslimHucresi ev={ev} />
              </TableCell>
              <TableCell label={t(`${s}.katilim`)}>
                <Katilim ev={ev} />
              </TableCell>
              <TableCell label={t(`${s}.kanit`)}>
                <Kanit ev={ev} />
              </TableCell>
              {admin ? (
                <TableCell label={t('sponsor.siparisleriGor')}>
                  <SiparisBaglantisi
                    ev={ev}
                    orders={orders}
                    sinif="text-sm font-semibold whitespace-nowrap text-primary underline-offset-2 hover:underline"
                  />
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </>
  );
}

export function SponsorlukSonuclari({
  sponsorship: sp,
  orders,
  admin,
}: {
  sponsorship: CompanySponsorshipDTO;
  /** Şirketin siparişler sayfası (`paths.company.orders`). */
  orders: string;
  /** Yönetici ipucu (`companyAdminHint`): satın alma bağlantıları. */
  admin: boolean;
}) {
  const t = useTranslations('company.insights');
  const format = useFormatter();
  const o = 'sponsor.ozet' as const;
  return (
    <section aria-labelledby="sonuclar-sponsor" className="flex flex-col gap-4">
      <SponsorGorunum
        baslik={
          <h2 id="sonuclar-sponsor" className="m-0 panel-baslik-2">
            {t('sponsor.baslik')}
          </h2>
        }
        kapsam={<KapsamRozeti>{t('kapsam.uygulanmaz')}</KapsamRozeti>}
        etiketler={{
          gorunum: t('sponsor.gorunum'),
          kartlar: t('sponsor.kartlar'),
          tablo: t('sponsor.tablo'),
        }}
        ozet={
          <IstatKutulari
            ogeler={(
              ['orders', 'event_count', 'lines', 'delivered', 'awaiting_confirmation'] as const
            ).map((key) => ({ anahtar: key, ad: t(`${o}.${key}`), deger: format.number(sp[key]) }))}
          />
        }
        not={
          sp.event_count > sp.events.length ? (
            <Ikincil>
              {t('sponsor.ilkleri', { shown: sp.events.length, total: sp.event_count })}
            </Ikincil>
          ) : undefined
        }
        kartlar={sp.events.map((ev) => (
          <SonucKarti key={ev.event_id} ev={ev} orders={orders} admin={admin} />
        ))}
        tablo={<SonucTablosu events={sp.events} orders={orders} admin={admin} />}
      />
    </section>
  );
}
