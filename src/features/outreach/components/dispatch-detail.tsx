import { CheckIcon, MinusIcon, TriangleAlertIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { Basamak } from '@/components/koro/grafik/basamak';
import { dagitimSayaci, kitleTahmini } from '@/components/koro/grafik/sayi';
import { SayiMetni } from '@/components/koro/grafik/sayi-metni';
import {
  DurumCipi,
  type DurumTonu,
  Ikincil,
  KartEtiketi,
  Vurgu,
} from '@/components/koro/panel/panel-p2';
import { TanimListesi } from '@/components/koro/panel/sayfa';
import { Link } from '@/i18n/navigation';
import type { AudienceCountDTO, DispatchDTO } from '@/lib/api/generated/model';
import { cn } from '@/lib/utils';

import { FailureReason } from './failure-reason';

/**
 * Gönderim ayrıntısı (WEB-113; brief 04 §4.11; WEB-196'dan beri çekmecede): hedeflenen → izin veren → ulaşan ("en az
 * N"; planlanmışta sayı yok) ve durum (üç adımlı çizelge + bilgi listesi).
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
            className="relative flex flex-1 flex-col items-center gap-2.5 text-center text-sm before:absolute before:top-[18px] before:right-1/2 before:left-[-50%] before:h-0.5 before:bg-border first:before:hidden"
          >
            <span
              className={cn(
                'relative z-10 inline-flex size-9.5 items-center justify-center rounded-full text-[15px] font-bold',
                hal === 'tamam' && 'bg-koro-mor text-koro-mor-ustu',
                hal === 'mevcut' &&
                  (sorun
                    ? 'bg-card text-destructive ring-2 ring-destructive ring-inset'
                    : 'bg-card text-primary ring-2 ring-primary ring-inset'),
                hal === 'sirada' && 'bg-muted text-muted-foreground',
              )}
            >
              {Simge ? <Simge aria-hidden="true" className="size-4.5" /> : i + 1}
            </span>
            <span className={hal === 'mevcut' ? 'font-bold' : 'text-muted-foreground'}>{ad}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Çekmecenin gövdesi: "Kaç öğrenciye ulaştı" (cümle + basamak grafiği; planlanmışta sayı yok) ve "Gönderim durumu"
 * (çizelge + bilgi listesi, başarısızlık nedeni). Çekmece 440 px olduğundan bölümler kart değil, kıl çizgiyle ayrılır.
 */
export function DispatchDetail({
  dispatch: d,
  segment,
  segmentHref,
}: {
  dispatch: DispatchDTO;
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
  const planli = d.status === 'scheduled';
  const kanallar = d.channels
    .map((c) => (t.has(`channels.${c}` as never) ? t(`channels.${c}` as never) : c))
    .join(', ');
  return (
    <>
      <section aria-labelledby="gonderim-huni" className="m-0 flex flex-col gap-3">
        <KartEtiketi>{t(planli ? 'detail.ulasacak' : 'detail.ulasti')}</KartEtiketi>
        <h3 id="gonderim-huni" className="m-0 text-lg leading-[26px] font-bold text-balance">
          {planli
            ? t('detail.planli')
            : t.rich(d.status === 'failed' ? 'detail.cumleBasarisiz' : 'detail.cumle', {
                sayi: () => (
                  <Vurgu>
                    <SayiMetni sayi={ulasan} />
                  </Vurgu>
                ),
              })}
        </h3>
        {planli ? (
          <Ikincil>{t('detail.planliNot')}</Ikincil>
        ) : (
          <>
            <Basamak
              baslik={t('detail.ulasti')}
              baslikGizli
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
          </>
        )}
      </section>
      <section aria-labelledby="gonderim-durum" className="m-0 flex flex-col gap-3 border-t pt-4">
        <h3 id="gonderim-durum" className="m-0 panel-govde-kucuk font-semibold">
          {t('detail.durum')}
        </h3>
        <Cizelge status={d.status} />
        <TanimListesi duzen="satir">
          {d.failure_reason ? (
            <div>
              <dt>{t('dispatch.failure')}</dt>
              <dd>
                <FailureReason code={d.failure_reason} />
              </dd>
            </div>
          ) : null}
          <div>
            <dt>{t('detail.kanal')}</dt>
            <dd>{kanallar}</dd>
          </div>
          <div>
            <dt>{t('detail.kitle')}</dt>
            <dd>
              {segment ? (
                <>
                  {segmentHref ? <Link href={segmentHref}>{segment.name}</Link> : segment.name}
                  <Ikincil>
                    <SayiMetni sayi={kitleTahmini(segment.estimate)} birim="ogrenci" />
                  </Ikincil>
                </>
              ) : (
                '—'
              )}
            </dd>
          </div>
          <div>
            <dt>{t('dispatch.created')}</dt>
            <dd>{zaman(d.created_at)}</dd>
          </div>
          <div>
            <dt>{t('dispatch.started')}</dt>
            <dd>{zaman(d.started_at)}</dd>
          </div>
          <div>
            <dt>{t('dispatch.completed')}</dt>
            <dd>{zaman(d.completed_at)}</dd>
          </div>
        </TanimListesi>
      </section>
    </>
  );
}
