import { CheckIcon, MinusIcon, TriangleAlertIcon } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';

import { kitleTahmini } from '@/components/koro/grafik/sayi';
import { SayiMetni } from '@/components/koro/grafik/sayi-metni';
import { Ikincil } from '@/components/koro/panel/panel-p2';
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

import { siparisDurumlari } from './order-summary';
import { SonucBolumu } from './results';

/**
 * Sonuçlar › Sponsorluk (WEB-169; koro-design v1.2 `sonuclar.mjs` `sponsorlukBlogu`, BE-189
 * `getCompanyStats.sponsorship`): etkinlik başına tek tablo: Etkinlik (düzenleyen · tarih) · Teslim x / y · Kanıt ·
 * Katılım tahmini · Siparişleri gör; teslimin altında siparişlerin bütün durumları sabit sırayla (R-008 E11: eski etiket
 * yalnız ilk durumu, Go'nun sırasına bağlı gösteriyordu). Kartlar/Tablo anahtarı, özet sayılar ve yan panel v1.2'de kalktı. Teslim ve
 * kanıt Go'nun; katılım yuvarlanmış tahmin ("yaklaşık N", eşik altı "10’dan az"); tutar ve kişi yok. "Siparişleri
 * gör" yalnız yönetici ipucunda (`admin`; satın alma ekranı) ve o etkinliğin siparişlerine (`?etkinlik=`, BE-199) gider.
 */

const ZAMAN = 'Europe/Istanbul';

function Kanit({ ev }: { ev: SponsoredEventDTO }) {
  const t = useTranslations('company.insights.sponsor');
  const satir = 'inline-flex items-center gap-1.5 text-[13px] font-semibold whitespace-nowrap';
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
          <TriangleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
          {t('reddedildi', { count: ev.evidence_rejected })}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Sipariş özeti (R-008 E11): "2 sipariş · 1 tamamlandı · 1 teslim sürüyor"; tek durumda "2 sipariş · tamamlandı".
 * Bütün durumlar sabit sırayla (`siparisDurumlari`): aynı dağılım her sırada aynı metni verir.
 */
function SiparisOzeti({ ev }: { ev: SponsoredEventDTO }) {
  const t = useTranslations('company.insights');
  const format = useFormatter();
  const locale = useLocale();
  const durumlar = siparisDurumlari(ev.order_statuses);
  if (ev.orders === 0 && durumlar.length === 0) return null;
  const ad = (key: string) =>
    (t.has(`siparisDurumu.${key}` as never)
      ? t(`siparisDurumu.${key}` as never)
      : key
    ).toLocaleLowerCase(locale);
  const parcalar = [
    t('sponsor.siparisSayisi', { count: ev.orders }),
    ...(durumlar.length === 1
      ? [ad(durumlar[0]!.key)]
      : durumlar.map((d) => `${format.number(d.count)} ${ad(d.key)}`)),
  ];
  return <span className="panel-govde-kucuk text-muted-foreground">{parcalar.join(' · ')}</span>;
}

/** Tahmin tek parça kalır ("yaklaşık 1.200"); dar sütunda satır onun önünden kırılır. */
function Tahmin({ deger }: { deger: Parameters<typeof kitleTahmini>[0] }) {
  return (
    <span className="whitespace-nowrap">
      <SayiMetni sayi={kitleTahmini(deger)} />
    </span>
  );
}

/** Katılım tahmini (`s1-katilim`): "Kayıt yaklaşık N · giriş yaklaşık N"; yoksa nedeni ("Veri yok" / henüz yapılmadı). */
function Katilim({ ev }: { ev: SponsoredEventDTO }) {
  const t = useTranslations('company.insights.sponsor');
  const p = ev.participation;
  if (!p) {
    return (
      <span className="panel-govde-kucuk text-muted-foreground">
        {ev.held ? t('veriYok') : t('yapilmadi')}
      </span>
    );
  }
  return (
    <span className="panel-govde-kucuk xl:whitespace-nowrap">
      {t.rich('katilim', {
        kayit: () => <Tahmin deger={p.registered} />,
        giris: () => <Tahmin deger={p.checked_in} />,
      })}
    </span>
  );
}

export function SponsorlukTablosu({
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
  const s = 'sponsor.sutun' as const;
  const ad = (ev: SponsoredEventDTO) => ev.title || t('sponsor.okunamadi');
  return (
    <SonucBolumu id="sonuclar-sponsorluk" baslik={t('sonuclar.sponsorluk')}>
      <Table>
        <TableCaption className="sr-only">{t('sponsor.baslik')}</TableCaption>
        <TableHead>
          <tr>
            <TableHeader scope="col">{t(`${s}.etkinlik`)}</TableHeader>
            <TableHeader scope="col">{t(`${s}.teslim`)}</TableHeader>
            <TableHeader scope="col">{t(`${s}.kanit`)}</TableHeader>
            <TableHeader scope="col">{t(`${s}.katilim`)}</TableHeader>
            {admin ? (
              <TableHeader scope="col">
                <span className="sr-only">{t('sponsor.siparisleriGor')}</span>
              </TableHeader>
            ) : null}
          </tr>
        </TableHead>
        <TableBody>
          {sp.events.map((ev) => (
            <TableRow key={ev.event_id}>
              <TableRowHeader>
                <span className="flex flex-col xl:min-w-48">
                  <span>{ad(ev)}</span>
                  <span className="panel-govde-kucuk font-normal text-muted-foreground">
                    {[
                      ev.organizer_name,
                      ev.starts_at
                        ? format.dateTime(new Date(ev.starts_at), {
                            dateStyle: 'long',
                            timeZone: ZAMAN,
                          })
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
              </TableRowHeader>
              <TableCell label={t(`${s}.teslim`)}>
                <span className="flex flex-col gap-0.5">
                  <span className="whitespace-nowrap tabular-nums">
                    {t('sponsor.teslimOrani', { delivered: ev.delivered, lines: ev.lines })}
                  </span>
                  <SiparisOzeti ev={ev} />
                </span>
              </TableCell>
              <TableCell label={t(`${s}.kanit`)}>
                <Kanit ev={ev} />
              </TableCell>
              <TableCell label={t(`${s}.katilim`)}>
                <Katilim ev={ev} />
              </TableCell>
              {admin ? (
                <TableCell>
                  <Link
                    href={`${orders}?${EVENT_PARAM}=${ev.event_id}`}
                    aria-label={t('sponsor.siparisleriGorEtiket', { title: ad(ev) })}
                    className="text-sm font-semibold whitespace-nowrap text-primary underline-offset-2 hover:underline"
                  >
                    {t('sponsor.siparisleriGor')}
                  </Link>
                </TableCell>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {sp.event_count > sp.events.length ? (
        <Ikincil>
          {t('sponsor.ilkleri', { shown: sp.events.length, total: sp.event_count })}
        </Ikincil>
      ) : null}
    </SonucBolumu>
  );
}
