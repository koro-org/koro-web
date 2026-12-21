import { CircleAlertIcon, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { fieldClasses } from '@/components/ui/field';
import { UcSes } from '@/components/ui/uc-ses';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { BosDurum } from '../bos-durum';
import type { ChipHref } from '../cip';
import { IskeletKart } from '../iskelet';
import { baglantiClassName } from './baslik-satiri';
import { PanelBaslik } from './panel-p2';

/**
 * Şirket paneli P1/P2 ekranlarının ek parçaları (koro-design `prototipler/panel/panel.css` `p1-`/`p4-`/`p5-`;
 * WEB-114). Sayfa iskeleti, başlık, kart, durum çipi, bant ve iskeletler WEB-113'ün `panel-p2.tsx`'indedir; burada
 * yalnız onda olmayanlar: yan kart sınıfı, bölüm başlığı, küçük hata kutusu, filtre boş hâli, tanım listesi, kart
 * ızgarası iskeleti ve satın alma ekranlarının recruiter görünüşü. Sunucu ve istemci bileşenlerinde çalışır.
 */

/** Çizgili beyaz kart (`p2-siparis-yan`, `p5-form-karti`; dolgu 20/24): yan sütun ve form kartları için sınıf. */
export const panelKartClassName =
  'min-w-0 rounded-2xl bg-card px-6 py-5 ring-1 ring-border ring-inset';

/** İçerik + 320 px yan kart (`p4-detay`, `p4-profil-kap`): 1100 px altında tek sütun. */
export const yanKartliClassName =
  'grid items-start gap-6 min-[1100px]:grid-cols-[minmax(0,1fr)_320px]';

/** Süzgeç satırındaki seçim kutusu (`koro-secim-kucuk`): 10 px köşe, normal ağırlık, içeriği kadar geniş. */
export const panelSecimClassName = cn(
  fieldClasses.control,
  'w-auto max-w-full rounded-[10px] pr-8 panel:min-h-11 lg:panel:min-h-9',
);

/** Süzgeç ve arama alanının etiketi (`p5-arama label`): 14/20, 600. */
export const panelEtiketClassName = 'text-sm leading-5 font-semibold';

/** İkincil küçük metin sınıfı (`p1-ikincil`, 13/18; öğesi `Ikincil`). */
export const ikincilClassName = 'm-0 panel-govde-kucuk text-muted-foreground';

export { baglantiClassName };

/** Bölüm başlığı (`panel-baslik-2`, 18/26). */
export function BolumBasligi({ className, ...props }: ComponentProps<'h2'>) {
  return <h2 className={cn('m-0 panel-baslik-2', className)} {...props} />;
}

/**
 * Küçük hata/uyarı kutusu (`p2-hata`, `p2-hata--kucuk`): simge + başlık + kısa metin + isteğe bağlı eylem. Sayfa
 * bölümü hatası `PanelHata`'dır; bu, form ve önizleme içindeki durumlar içindir (önizleme hesaplanamadı, sipariş
 * oluşmuş olabilir, talep engeli). Duyuru rolü: hata `alert`, sonucu belirsiz uyarı `status`, sayfanın kendi durumu
 * (`PanelDurum`: zaten yeni sayfa) `null`. `heading`: kutu sayfanın bölüm başlığıysa başlık `h2`.
 */
export function HataKutusu({
  title,
  body,
  action,
  small = false,
  icon: Icon = CircleAlertIcon,
  iconClassName = 'text-destructive',
  heading = false,
  role = 'alert',
  className,
}: {
  /** Yalnız sayfanın h1'i durumu zaten söylüyorsa boş (`PanelDurum`, menüde olmayan adres). */
  title?: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  small?: boolean;
  icon?: LucideIcon;
  iconClassName?: string;
  heading?: boolean;
  role?: 'alert' | 'status' | null;
  className?: string;
}) {
  const Title = heading ? 'h2' : 'p';
  return (
    <div
      role={role ?? undefined}
      className={cn(
        'flex flex-wrap items-center text-foreground',
        small ? 'gap-3' : 'gap-4',
        className,
      )}
    >
      <Icon aria-hidden="true" className={cn('size-6 shrink-0', iconClassName)} />
      <div className={cn('flex min-w-0 flex-[1_1_16em] flex-col', heading ? 'gap-1' : 'gap-0.5')}>
        {title ? (
          <Title
            className={cn('m-0 font-bold', small ? 'text-[15px] leading-[22px]' : 'panel-baslik-2')}
          >
            {title}
          </Title>
        ) : null}
        {body ? <p className={ikincilClassName}>{body}</p> : null}
      </div>
      {action}
    </div>
  );
}

/** Filtre sonucu yok (`p2-sekme-bos`): kesik üç ses + tek cümle + "Filtreleri temizle". */
export function FiltreBos({
  title,
  clearHref,
  className,
}: {
  title: ReactNode;
  clearHref: ChipHref;
  className?: string;
}) {
  const t = useTranslations('koro.panelSayfa');
  return (
    <div className={cn('flex flex-col items-center gap-3 px-4 py-6 text-center', className)}>
      <UcSes empty size="sm" />
      <p className="m-0 panel-baslik-2">{title}</p>
      <Link href={clearHref} className={buttonVariants({ size: 'sm' })}>
        {t('clearFilters')}
      </Link>
    </div>
  );
}

/** Kart ızgarası iskeleti (`iskeletIzgara`): kart iskeletleri, yalnız ilki canlı (paket kataloğu). */
export function IzgaraIskeleti({ count = 3 }: { count?: number }) {
  const t = useTranslations('koro.panelSayfa');
  return (
    <ul
      aria-busy="true"
      className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4 p-0"
    >
      {Array.from({ length: count }, (_, i) => (
        <li key={i}>
          <IskeletKart live={i === 0} label={t('loadingText')} liveLabel={t('loading')} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Sayfa düzeyi tanım listesi. `izgara` (varsayılan, prototip `p2-liste`): etiket üstte, değer altta; geniş kapta yan
 * yana sütunlar, üstte kıl çizgi. `dar` (`p2-liste--dar`): tek sütun, çizgisiz (yan sütun). `satir` (`p4-toplam`):
 * etiket solda, değer sağda, satırlar arasında kıl çizgi (tutar dökümü).
 */
const TANIM_DUZENI = {
  izgara:
    'grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-x-6 gap-y-4 border-t pt-4 [&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:gap-0.5 [&_dd]:items-start [&_dd]:font-medium',
  dar: 'grid grid-cols-[minmax(0,1fr)] gap-3 [&>div]:flex [&>div]:min-w-0 [&>div]:flex-col [&>div]:gap-0.5 [&_dd]:items-start [&_dd]:font-medium',
  satir:
    'flex flex-col [&>div]:grid [&>div]:grid-cols-[minmax(7rem,2fr)_minmax(0,3fr)] [&>div]:gap-3 [&>div]:border-b [&>div]:py-2.5 [&>div:last-child]:border-b-0',
} as const;

export function TanimListesi({
  className,
  duzen = 'izgara',
  ...props
}: ComponentProps<'dl'> & { duzen?: keyof typeof TANIM_DUZENI }) {
  return (
    <dl
      className={cn(
        'm-0 [&_dd]:m-0 [&_dd]:flex [&_dd]:flex-col [&_dd]:gap-0.5 [&_dt]:panel-govde-kucuk [&_dt]:font-normal [&_dt]:text-muted-foreground',
        TANIM_DUZENI[duzen],
        className,
      )}
      {...props}
    />
  );
}

/**
 * Satın alma ekranının recruiter'a görünüşü (`yoneticiSarmal`): "<Sayfa> yalnız şirket yöneticilerine açık." + "Ana
 * sayfaya dön". Yalnız ipucu: yetki Go'da (recruiter'ın isteği zaten 403 alır).
 */
export function YoneticiyeAcik({ page, homeHref }: { page: string; homeHref: string }) {
  const t = useTranslations('koro.panelSayfa.yoneticiye');
  return (
    <>
      <PanelBaslik>{page}</PanelBaslik>
      <BosDurum
        kind="start"
        title={t('title', { page })}
        description={t('body')}
        action={
          <Link href={homeHref} className={buttonVariants({ size: 'sm' })}>
            {t('home')}
          </Link>
        }
      />
    </>
  );
}
