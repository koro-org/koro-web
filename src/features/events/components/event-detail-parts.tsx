import { ArrowUpRightIcon, CalendarPlusIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ComponentType, ReactNode } from 'react';

import { KirpmaKapak } from '@/components/koro/kirpma-kapak';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { PublicImage } from '@/features/public/components/public-image';
import { cn } from '@/lib/utils';

import type { CtaNote } from '../detail';

/**
 * D şablonunun (07 §4.2) Koro ve toplanan etkinlikte ortak küçük parçaları. Hepsi senkron (sunucu ve istemcide,
 * testte `renderWithProviders` ile çizilir).
 */

/** Görsel yuvası: 4:5 çerçeve, afiş/kapak kırpılmadan (`object-contain`, kenarda `zemin-ton`); yoksa yedek kapak. */
export function EventMedia({
  src,
  alt,
  seed,
  label,
}: {
  src?: string;
  alt: string;
  /** Yedek kapağın kadraj anahtarı (düzenleyen kimliği/adı). */
  seed: string;
  /** Yedek kapaktaki çip (düzenleyen adı). */
  label?: string;
}) {
  const frame = 'max-h-[70svh] w-full overflow-hidden rounded-koro-kart';
  if (src) {
    return (
      <div className={cn(frame, 'aspect-[4/5] bg-secondary')}>
        <PublicImage src={src} alt={alt} className="size-full object-contain" />
      </div>
    );
  }
  // Yedek kapak: ortak `KirpmaKapak` dikey kadrajı (DS 300:380, 4:5'e en yakın onaylı oran).
  return (
    <KirpmaKapak
      seed={seed}
      label={label}
      ratio="dikey"
      decorative
      className={cn(frame, 'border')}
    />
  );
}

/** Başlığın altındaki simgeli bilgi satırları (düzenleyen, tarih, yer). Değeri olmayan satır çizilmez. */
export function FactList({ children }: { children: ReactNode }) {
  return <ul className="m-0 flex list-none flex-col gap-2 p-0 text-base">{children}</ul>;
}

export function Fact({
  icon: Icon,
  label,
  children,
}: {
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' }>;
  /** Ekran okuyucu etiketi ("Tarih", "Yer"); görünmez. */
  label: string;
  children: ReactNode;
}) {
  return (
    <li className="flex min-w-0 items-start gap-2">
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
      <span className="sr-only">{label}: </span>
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

/**
 * Kayıt kartının altındaki tek satır (AS §4.3). Durum cümle değil, kısa satır ya da rozet (07 §1 ilke 5). `bare`:
 * mobil çubukta düğmenin yerine duran durum satırı (`cta-note` değil; çubuk notları gizler).
 */
export function CtaNoteText({ note, bare = false }: { note: CtaNote; bare?: boolean }) {
  const t = useTranslations('events.detail.notes');
  let text: ReactNode;
  switch (note.key) {
    case 'attending':
      text = t('attending', { count: note.count });
      break;
    case 'lastSeats':
      text = <Badge variant="warning">{t('lastSeats', { count: note.count })}</Badge>;
      break;
    case 'cancelled':
      text = note.reason ? t('cancelledWithReason', { reason: note.reason }) : t('cancelled');
      break;
    default:
      text = t(note.key);
  }
  return (
    <p data-slot={bare ? 'cta-status' : 'cta-note'} className="m-0 text-sm text-muted-foreground">
      {text}
    </p>
  );
}

/**
 * Dış adrese giden birincil düğme ("Başvuru formunu aç ↗", "Instagram'da gör ↗"): yeni sekme, `nofollow`
 * (sıralama sinyali yok), `noopener`; ekran okuyucu "yeni sekmede açılır" duyar.
 */
export function ExternalAction({
  href,
  children,
  newTab,
}: {
  href: string;
  children: ReactNode;
  /** "(yeni sekmede açılır)". */
  newTab: string;
}) {
  return (
    <span data-slot="cta-action" className="flex">
      <a
        href={href}
        target="_blank"
        rel="nofollow noopener noreferrer"
        className={buttonVariants({ variant: 'default' })}
      >
        {children}
        <ArrowUpRightIcon aria-hidden="true" />
        <span className="sr-only">{newTab}</span>
      </a>
    </span>
  );
}

/**
 * "Takvime ekle": sunucuda üretilmiş iCalendar dosyası `data:` bağlantısıyla indirilir. Kayıt gerekmeyen etkinlikte
 * birincil düğme (`primary`), diğerlerinde ikincil simge.
 */
export function CalendarLink({
  href,
  fileName,
  label,
  primary = false,
}: {
  href: string;
  fileName: string;
  label: string;
  primary?: boolean;
}) {
  if (primary) {
    return (
      <span data-slot="cta-action" className="flex">
        <a href={href} download={fileName} className={buttonVariants({ variant: 'default' })}>
          <CalendarPlusIcon aria-hidden="true" />
          {label}
        </a>
      </span>
    );
  }
  return (
    <a
      href={href}
      download={fileName}
      aria-label={label}
      title={label}
      className={buttonVariants({ variant: 'ghost', size: 'icon' })}
    >
      <CalendarPlusIcon aria-hidden="true" />
    </a>
  );
}
