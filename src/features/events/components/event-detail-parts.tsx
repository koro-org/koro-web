import { BadgeCheckIcon, CircleAlertIcon, ExternalLinkIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';
import type { ComponentType, ReactNode } from 'react';

import { KirpmaKapak } from '@/components/koro/kirpma-kapak';
import { Amblem } from '@/components/koro/kulup-karti';
import { buttonVariants } from '@/components/ui/button';
import { PublicImage } from '@/features/public/components/public-image';
import { DurumRozeti } from '@/features/registration/components/registration-parts';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { type CtaMoment, type CtaNote, formatMoment } from '../detail';

/**
 * Ayrıntı şablonunun (koro-design S1 `koro-detay`) Koro ve toplanan etkinlikte ortak küçük parçaları. Hepsi senkron
 * (sunucu ve istemcide, testte `renderWithProviders` ile çizilir).
 */

/** Görsel yuvasının ölçüleri; `before`: şablonun dar ekranda görsel gelmeden tuttuğu yer (aynı ölçü, WEB-213). */
export const POSTER_FRAME = {
  self: 'aspect-[4/5] max-h-[70svh] w-full',
  before:
    'max-md:before:aspect-[4/5] max-md:before:max-h-[70svh] max-md:before:w-full max-md:before:self-start',
};
export const STRIP_HEIGHT = { self: 'h-20', before: 'max-md:before:h-20' };

/**
 * Görsel yuvası (S1 `koro-detay__gorsel`): 4:5 çerçeve, afiş kırpılmadan (`object-contain`); yoksa kırpma kapak (dar
 * ekranda şerit, 768 px üstünde dikey).
 */
export function EventMedia({
  src,
  alt,
  seed,
}: {
  src?: string;
  alt: string;
  /** Yedek kapağın kadraj anahtarı (düzenleyen kimliği/adı). */
  seed: string;
}) {
  if (src) {
    return (
      <div className={cn(POSTER_FRAME.self, 'overflow-hidden bg-secondary')}>
        <PublicImage src={src} alt={alt} className="size-full object-contain" />
      </div>
    );
  }
  // Dar ekranda yalnız geometrik kapağın ortasını al. Afişin tamamı yukarıda görünür.
  return (
    <>
      <div className={cn(STRIP_HEIGHT.self, 'flex items-center overflow-hidden md:hidden')}>
        <KirpmaKapak seed={seed} ratio="genis" decorative className="w-full shrink-0" />
      </div>
      <KirpmaKapak
        seed={seed}
        ratio="dikey"
        decorative
        className="hidden aspect-[4/5] w-full md:block"
      />
    </>
  );
}

/**
 * Başlığın altındaki kulüp satırı (S1 `koro-detay__kulup`): 32 px amblem, ad (kulüp sayfasına), doğrulama tiki ve
 * üniversite hapı. Kulübün kartı okunamazsa yalnız ad.
 */
export function Organizer({
  name,
  href,
  seed,
  logoUrl,
  verified,
  university,
}: {
  name: string;
  href?: string;
  seed: string;
  logoUrl?: string;
  verified?: boolean;
  university?: string;
}) {
  const t = useTranslations('koro.club');
  return (
    <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-base leading-[22px]">
      <Amblem
        name={name}
        seed={seed}
        logoUrl={logoUrl}
        className="size-8 rounded-[10px] border-0 text-[13px]"
      />
      {href ? (
        <Link
          href={href}
          className="inline-flex min-h-11 items-center font-bold text-foreground no-underline hover:underline"
        >
          {name}
        </Link>
      ) : (
        <span className="font-bold">{name}</span>
      )}
      {verified ? (
        <BadgeCheckIcon
          role="img"
          aria-label={t('verified')}
          className="size-5 shrink-0 text-primary"
        />
      ) : null}
      {university ? (
        <span className="ml-1 rounded-full bg-secondary px-2.5 py-0.5 text-[13px] leading-[18px] font-semibold text-secondary-foreground">
          {university}
        </span>
      ) : null}
    </p>
  );
}

/** Olgular (S1 `koro-detay__olgular`): simgeli satırlar (tarih, yer). Değeri olmayan satır çizilmez. */
export function FactList({ children }: { children: ReactNode }) {
  return <ul className="m-0 flex list-none flex-col gap-2 p-0 text-base leading-6">{children}</ul>;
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
    <li className="flex min-w-0 items-start gap-3">
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary" />
      <span className="sr-only">{label}: </span>
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

/**
 * Kayıt kartının durumu (S1 `koro-kayit-karti__hal`). `line`: birincil düğmenin altındaki tek satır ("14 kişi
 * katılıyor", "Kontenjan doldu"). Değilse düğmesiz durum: "Dolu" / "İptal edildi" rozeti + satır, "Sona erdi" ve
 * "Kayıt gerekmez" tek başına koyu satır.
 */
export function CtaStatus({ note, line = false }: { note: CtaNote; line?: boolean }) {
  const t = useTranslations('events.detail.notes');
  const format = useFormatter();
  const moment = (m: CtaMoment, prefix: 'registrationOpens' | 'registrationDeadline') => {
    const { day, ...values } = formatMoment(format, m);
    const suffix = { today: 'Today', tomorrow: 'Tomorrow', date: 'On' } as const;
    return t(`${prefix}${suffix[day]}`, values);
  };
  let text: string;
  switch (note.key) {
    case 'attending':
      text = t('attending', { count: note.count });
      break;
    case 'cancelled':
      text = note.reason ? t('cancelledWithReason', { reason: note.reason }) : t('cancelled');
      break;
    case 'registrationNotOpen':
      // Açılış anı biliniyorsa "Kayıt yarın 10:00'da açılıyor." (WEB-175 K03).
      text =
        note.at && note.timeZone && note.now
          ? moment({ at: note.at, timeZone: note.timeZone, now: note.now }, 'registrationOpens')
          : t('registrationNotOpen');
      break;
    case 'registrationDeadline':
      text = moment(note, 'registrationDeadline');
      break;
    default:
      text = t(note.key);
  }
  const lineClass = 'm-0 text-[15px] leading-[22px] text-muted-foreground';
  if (line) {
    return (
      <p data-slot="cta-note" className={lineClass}>
        {text}
      </p>
    );
  }
  if (note.key === 'full' || note.key === 'cancelled') {
    return (
      <>
        <DurumRozeti tone={note.key === 'full' ? 'dolu' : 'iptal'}>
          {note.key === 'cancelled' ? (
            <CircleAlertIcon aria-hidden="true" className="size-3.75" />
          ) : null}
          {t(note.key === 'full' ? 'fullBadge' : 'cancelled')}
        </DurumRozeti>
        <p data-slot="cta-note" className={lineClass}>
          {text}
        </p>
      </>
    );
  }
  return (
    <p data-slot="cta-note" className="m-0 text-[17px] leading-6 font-semibold text-foreground">
      {text}
    </p>
  );
}

/**
 * Dış adrese giden birincil düğme ("Formu aç ↗", "Instagram'da gör ↗"): yeni sekme, `nofollow`, `noopener`; ekran
 * okuyucu "yeni sekmede açılır" duyar.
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
        className={cn(buttonVariants({ variant: 'default' }))}
      >
        {children}
        <ExternalLinkIcon aria-hidden="true" />
        <span className="sr-only">{newTab}</span>
      </a>
    </span>
  );
}
