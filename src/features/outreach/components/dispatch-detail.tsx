import { CheckIcon, MinusIcon, TriangleAlertIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Basamak } from '@/components/koro/grafik/basamak';
import { dagitimSayaci, kitleTahmini } from '@/components/koro/grafik/sayi';
import { SayiMetni } from '@/components/koro/grafik/sayi-metni';
import {
  cumleSinifi,
  DurumCipi,
  type DurumTonu,
  IcgoruKarti,
  Ikincil,
  KartEtiketi,
  Vurgu,
  YalinKart,
} from '@/components/koro/panel/panel-p2';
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
import { Link } from '@/i18n/navigation';
import type { AudienceCountDTO, DispatchDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

import { FailureReason } from './failure-reason';

/**
 * Gönderim ayrıntısı (WEB-113; prototip P2 `gonderim.html`, brief 04 §4.11): "Kaç öğrenciye ulaştı" kartı (hedeflenen →
 * izin veren → ulaşan, "en az N"; planlanmışta sayı yok) ve "Gönderim durumu" kartı (üç adımlı çizelge + bilgi listesi).
 * Sayılar Go'nun yayımlanmış sayaçları; `null` koşmuş gönderimde "10’dan az", koşmamışta sayı yok.
 */

export const DISPATCH_TONU: Record<DispatchDTO['status'], DurumTonu> = {
  scheduled: 'notr',
  running: 'vurgu',
  completed: 'basari',
  cancelled: 'notr',
  failed: 'hata',
};

export function DispatchStatusChip({ status }: { status: DispatchDTO['status'] }) {
  const t = useTranslations('outreach.statuses');
  return <DurumCipi ton={DISPATCH_TONU[status]}>{t(status)}</DurumCipi>;
}

type Adim = 'tamam' | 'mevcut' | 'sirada';

const CIZELGE: Record<DispatchDTO['status'], readonly [Adim, Adim, Adim]> = {
  scheduled: ['mevcut', 'sirada', 'sirada'],
  running: ['tamam', 'mevcut', 'sirada'],
  completed: ['tamam', 'tamam', 'tamam'],
  failed: ['tamam', 'tamam', 'mevcut'],
  cancelled: ['tamam', 'sirada', 'mevcut'],
};

/** Durum çizelgesi (DS `koro-adimlar`): Planlandı → Gönderiliyor → Tamamlandı; son adım başarısızda "Gönderilemedi". */
function Cizelge({ status }: { status: DispatchDTO['status'] }) {
  const t = useTranslations('outreach');
  const son = status === 'failed' || status === 'cancelled' ? status : 'completed';
  const adlar = [t('statuses.scheduled'), t('statuses.running'), t(`statuses.${son}`)];
  return (
    <ol
      aria-label={t('detail.cizelge')}
      className="m-0 mx-auto my-2 flex w-full max-w-105 list-none items-start p-0"
    >
      {adlar.map((ad, i) => {
        const hal = CIZELGE[status][i]!;
        const sorun = hal === 'mevcut' && (status === 'failed' || status === 'cancelled');
        const Simge =
          hal === 'tamam'
            ? CheckIcon
            : sorun
              ? status === 'failed'
                ? TriangleAlertIcon
                : MinusIcon
              : null;
        return (
          <li
            key={ad}
            aria-current={hal === 'mevcut' ? 'step' : undefined}
            className="relative flex flex-1 flex-col items-center gap-2 text-center text-[13px] leading-[18px] font-semibold before:absolute before:top-4 before:right-1/2 before:left-[-50%] before:h-0.5 before:bg-border first:before:hidden"
          >
            <span
              className={cn(
                'relative z-10 inline-flex size-8 items-center justify-center rounded-full text-sm font-bold',
                hal === 'tamam' && 'bg-primary text-primary-foreground',
                hal === 'mevcut' &&
                  (sorun
                    ? 'bg-card text-destructive ring-2 ring-destructive ring-inset'
                    : 'bg-card text-primary ring-2 ring-primary ring-inset'),
                hal === 'sirada' && 'bg-muted text-muted-foreground',
              )}
            >
              {Simge ? <Simge aria-hidden="true" className="size-4.5" /> : i + 1}
            </span>
            <span className={hal === 'sirada' ? 'text-muted-foreground' : undefined}>{ad}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Satir({ ad, children }: { ad: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="panel-govde-kucuk font-normal text-muted-foreground">{ad}</dt>
      <dd className="m-0 flex flex-col items-start gap-0.5 panel-govde font-medium">{children}</dd>
    </div>
  );
}

export function DispatchDetailCards({
  dispatch: d,
  baslik,
  segment,
  segmentHref,
}: {
  dispatch: DispatchDTO;
  /** Gönderinin başlığı (grafiğin görünür başlığı); okunamazsa yok. */
  baslik?: string;
  /** Kitlenin adı ve saklı tahmini (`getSegment`); okunamazsa yok. */
  segment?: { name: string; estimate: AudienceCountDTO | undefined };
  segmentHref?: string;
}) {
  const t = useTranslations('outreach');
  const tInsights = useTranslations('company.insights.gonderim');
  const format = useFormatter();
  const zaman = (iso: string | undefined) =>
    iso
      ? format.dateTime(new Date(iso), {
          dateStyle: 'long',
          timeStyle: 'short',
          timeZone: 'Europe/Istanbul',
        })
      : '—';
  const kostu = Boolean(d.started_at);
  const ulasan = dagitimSayaci(d.sent_count, kostu);
  const kanallar = d.channels
    .map((c) => (t.has(`channels.${c}` as never) ? t(`channels.${c}` as never) : c))
    .join(', ');
  const ilk =
    d.status === 'scheduled' ? (
      <YalinKart aria-labelledby="gonderim-kart-huni">
        <KartEtiketi>{t('detail.ulasacak')}</KartEtiketi>
        <h2 id="gonderim-kart-huni" className={cumleSinifi}>
          {t('detail.planli')}
        </h2>
        <Ikincil>{t('detail.planliNot')}</Ikincil>
      </YalinKart>
    ) : (
      <IcgoruKarti
        id="gonderim-kart-huni"
        etiket={t('detail.ulasti')}
        cumle={t.rich(d.status === 'failed' ? 'detail.cumleBasarisiz' : 'detail.cumle', {
          sayi: () => (
            <Vurgu>
              <SayiMetni sayi={ulasan} />
            </Vurgu>
          ),
        })}
      >
        <Basamak
          baslik={baslik ?? t('detail.ulasti')}
          baslikGizli={!baslik}
          tablo={{ ad: tInsights('adim'), deger: tInsights('kisi') }}
          adimlar={[
            {
              anahtar: 'eligible',
              ad: tInsights('hedeflenen'),
              deger: dagitimSayaci(d.eligible_count, kostu),
            },
            {
              anahtar: 'consented',
              ad: d.commercial ? t('detail.izinVeren') : t('dispatch.reachable'),
              deger: dagitimSayaci(d.consented_count, kostu),
            },
            { anahtar: 'sent', ad: tInsights('ulasan'), deger: ulasan },
          ]}
        />
        <Ikincil>{tInsights('gizlilik')}</Ikincil>
      </IcgoruKarti>
    );
  return (
    <div className="flex flex-col gap-4">
      {ilk}
      <YalinKart aria-labelledby="gonderim-kart-durum">
        <KartEtiketi>{t('detail.durum')}</KartEtiketi>
        <h2 id="gonderim-kart-durum" className="sr-only">
          {t('detail.durum')}
        </h2>
        <Cizelge status={d.status} />
        <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-6 gap-y-4 border-t pt-4">
          <Satir ad={t('detail.kanal')}>{kanallar}</Satir>
          <Satir ad={t('detail.kitle')}>
            {segment ? (
              <>
                {segmentHref ? <Link href={segmentHref}>{segment.name}</Link> : segment.name}
                <Ikincil className="font-normal">
                  <SayiMetni sayi={kitleTahmini(segment.estimate)} birim="ogrenci" />
                </Ikincil>
              </>
            ) : (
              '—'
            )}
          </Satir>
          <Satir ad={t('dispatch.created')}>{zaman(d.created_at)}</Satir>
          <Satir ad={t('dispatch.started')}>{zaman(d.started_at)}</Satir>
          <Satir ad={t('dispatch.completed')}>{zaman(d.completed_at)}</Satir>
          {d.failure_reason ? (
            <Satir ad={t('dispatch.failure')}>
              <FailureReason code={d.failure_reason} />
            </Satir>
          ) : null}
        </dl>
      </YalinKart>
    </div>
  );
}

/** Gönderimler listesi (Duyurular › Gönderimler): satır ayrıntıya gider; sayılar "en az N". */
export function DispatchTable({
  items,
  href,
}: {
  items: readonly DispatchDTO[];
  href: (dispatchId: string) => string;
}) {
  const t = useTranslations('outreach');
  const tInsights = useTranslations('company.insights.gonderim');
  const format = useFormatter();
  return (
    <Table>
      <TableCaption className="sr-only">{t('list.title')}</TableCaption>
      <TableHead>
        <tr>
          <TableHeader scope="col">{t('dispatch.created')}</TableHeader>
          <TableHeader scope="col">{t('dispatch.status')}</TableHeader>
          <TableHeader scope="col">{t('dispatch.channels')}</TableHeader>
          <TableHeader scope="col">{tInsights('hedeflenen')}</TableHeader>
          <TableHeader scope="col">{tInsights('ulasan')}</TableHeader>
        </tr>
      </TableHead>
      <TableBody>
        {items.map((d) => {
          const kostu = Boolean(d.started_at);
          return (
            <TableRow key={d.dispatch_id}>
              <TableRowHeader>
                <Link href={href(d.dispatch_id)} className="font-medium">
                  {format.dateTime(new Date(d.created_at), {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                    timeZone: 'Europe/Istanbul',
                  })}
                </Link>
              </TableRowHeader>
              <TableCell label={t('dispatch.status')}>
                <DispatchStatusChip status={d.status} />
              </TableCell>
              <TableCell label={t('dispatch.channels')}>
                {d.channels
                  .map((c) => (t.has(`channels.${c}` as never) ? t(`channels.${c}` as never) : c))
                  .join(', ')}
              </TableCell>
              <TableCell label={tInsights('hedeflenen')} className="whitespace-nowrap">
                <SayiMetni sayi={dagitimSayaci(d.eligible_count, kostu)} />
              </TableCell>
              <TableCell label={tInsights('ulasan')} className="whitespace-nowrap">
                <SayiMetni sayi={dagitimSayaci(d.sent_count, kostu)} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
