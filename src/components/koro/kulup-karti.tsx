import { BadgeCheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { initials } from '@/components/ui/avatar';
import { PublicImage } from '@/features/public/components/public-image';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { KirpmaKapak, seedIndex } from './kirpma-kapak';

/**
 * Amblem (koro-design `koro-amblem`): kulübün logosu; yoksa iki harf `mor`, `mandalina` ya da `limon` zeminde
 * (kimliğe göre kararlı). Ad yanında okunduğu için süstür. `KulupKarti`, `UniversiteKutusu` ve kulüp başlığı
 * (WEB-100) ortak kullanır.
 */
const AMBLEM_TONES = [
  'bg-koro-mor text-koro-mor-ustu',
  'bg-koro-mandalina text-koro-mandalina-ustu',
  'bg-koro-limon text-koro-limon-ustu',
] as const;
const AMBLEM_SIZES = {
  // S1 `koro-amblem--mini`: 32 px, 10 px köşe.
  sm: 'size-8 rounded-[10px] border-0 text-[13px]',
  md: 'size-[76px] rounded-[22px] border-4 text-2xl',
  lg: 'size-28 rounded-[30px] border-[5px] text-4xl',
} as const;

export function Amblem({
  name,
  seed,
  logoUrl,
  abbr,
  size = 'md',
  className,
}: {
  name: string;
  /** Logo yoksa yazılan kısaltma; verilmezse adın ilk iki sözcüğünün baş harfleri. */
  abbr?: string;
  /** Renk seçimi için kararlı anahtar (kulüp kimliği); verilmezse ad. */
  seed?: string;
  logoUrl?: string;
  size?: keyof typeof AMBLEM_SIZES;
  className?: string;
}) {
  return (
    <span
      data-slot="amblem"
      aria-hidden="true"
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden border-card font-bold tracking-[-0.02em]',
        AMBLEM_SIZES[size],
        logoUrl ? 'bg-card' : AMBLEM_TONES[seedIndex(seed ?? name, AMBLEM_TONES.length)],
        className,
      )}
    >
      {logoUrl ? (
        <PublicImage src={logoUrl} alt="" className="size-full object-cover" />
      ) : (
        (abbr ?? initials(name))
      )}
    </span>
  );
}

/** Kulüp kartının görünüm modeli. Eşleme `features/clubs` (`ClubCardView`) tarafında yazılır. */
export type KulupKartiVerisi = {
  id: string;
  href: string;
  name: string;
  /** Kategori etiketi (çevrilmiş). */
  category?: string;
  /** Üniversitenin kısa adı ("YTÜ"). */
  university?: string;
  description?: string;
  logoUrl?: string;
  /** Kulübün kapak fotoğrafı (kalıcı public medya); yoksa kırpma kapak. */
  coverUrl?: string;
  /** Sahiplenilmiş kulüp: adın yanında doğrulama tiki (07 §6.3; fark olumlu tarafta). */
  verified?: boolean;
  followers?: number;
};

/**
 * Kulüp kartı (koro-design `KulupKarti`): kapak (fotoğraf ya da kırpma), kapağın altına taşan amblem, ad + tik,
 * "Kategori · Üniversite", iki satır açıklama ve tek eylem yuvası ("Takip et"; okurun durumuna göre çağıran verir).
 * Kart tıklanır (ad bağlantısı `::after`), eylem üst katmanda kardeş öğe (07 Ç-1).
 */
export function KulupKarti({
  club,
  headingLevel = 3,
  action,
  className,
}: {
  club: KulupKartiVerisi;
  headingLevel?: 2 | 3 | 4;
  action?: ReactNode;
  className?: string;
}) {
  const t = useTranslations('koro.club');
  const Heading = (['h2', 'h3', 'h4'] as const)[headingLevel - 2]!;
  const meta = [club.category, club.university].filter(Boolean).join(' · ');
  return (
    <article
      data-slot="kulup-karti"
      className={cn(
        'relative flex min-w-0 flex-col overflow-hidden rounded-koro-kart border bg-card text-card-foreground transition-colors hover:border-primary/40',
        'has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring',
        className,
      )}
    >
      <div className="relative aspect-[413/190] overflow-hidden bg-muted">
        {club.coverUrl ? (
          <PublicImage src={club.coverUrl} alt="" className="size-full object-cover" />
        ) : (
          <KirpmaKapak fill decorative ratio="genis" seed={club.id} />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2 px-5 pb-5">
        <Amblem
          name={club.name}
          seed={club.id}
          logoUrl={club.logoUrl}
          className="-mt-[38px] self-start"
        />
        <div className="flex min-w-0 items-center gap-1.5">
          <Heading className="my-0 truncate text-lg leading-6 font-bold">
            <Link
              href={club.href}
              data-card-link=""
              className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
            >
              {club.name}
            </Link>
          </Heading>
          {club.verified ? (
            <BadgeCheckIcon
              role="img"
              aria-label={t('verified')}
              className="size-5 shrink-0 text-primary"
            />
          ) : null}
        </div>
        {meta ? <p className="truncate text-sm text-muted-foreground">{meta}</p> : null}
        {club.description ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">{club.description}</p>
        ) : null}
        {club.followers !== undefined || action ? (
          <div className="mt-auto flex items-center justify-between gap-3 pt-1">
            {club.followers !== undefined ? (
              <span className="text-sm text-muted-foreground tabular-nums">
                {t('followers', { count: club.followers })}
              </span>
            ) : (
              <span />
            )}
            {action ? <div className="relative z-10">{action}</div> : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

/** Üniversite kutusunun görünüm modeli. */
export type UniversiteKutusuVerisi = {
  id: string;
  href: string;
  name: string;
  shortName?: string;
  logoUrl?: string;
  /** Go'nun verdiği yaklaşan etkinlik sayısı; yoksa ya da 0 ise satır yok (07 ilke 6). */
  upcomingEvents?: number;
};

/**
 * Üniversite kutusu (ana sayfa "Üniversiteler", AS §4.1; Luma şehir kutuları gibi): logo ya da kısaltma amblemi, ad
 * ve "[N] yaklaşan etkinlik". Kutunun tamamı bağlantı; başka eylem yok.
 */
export function UniversiteKutusu({
  university,
  headingLevel = 3,
  className,
}: {
  university: UniversiteKutusuVerisi;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}) {
  const t = useTranslations('koro.university');
  const Heading = (['h2', 'h3', 'h4'] as const)[headingLevel - 2]!;
  return (
    <article
      data-slot="universite-kutusu"
      className={cn(
        'relative flex min-w-0 items-center gap-3 rounded-koro-kart border bg-card p-4 text-card-foreground transition-colors hover:border-primary/40',
        'has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring',
        className,
      )}
    >
      <Amblem
        name={university.name}
        abbr={
          university.shortName && [...university.shortName].length <= 4
            ? university.shortName
            : undefined
        }
        seed={university.id}
        logoUrl={university.logoUrl}
        size="sm"
      />
      <div className="flex min-w-0 flex-col">
        <Heading className="my-0 line-clamp-2 text-base leading-6 font-bold">
          <Link
            href={university.href}
            data-card-link=""
            className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
          >
            {university.name}
          </Link>
        </Heading>
        {university.upcomingEvents ? (
          <p className="text-sm text-muted-foreground tabular-nums">
            {t('upcoming', { count: university.upcomingEvents })}
          </p>
        ) : null}
      </div>
    </article>
  );
}
