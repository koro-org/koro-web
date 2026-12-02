import type { ComponentProps } from 'react';

import { PublicImage } from '@/features/public/components/public-image';
import { cn } from '@/lib/utils';

/**
 * Avatar (shadcn/ui `Avatar` adları; WEB-093): kulüp amblemi, şirket logosu, kişi baş harfleri. Görsel yalnız
 * `PublicImage` ile (mimari test: `<img>` tek yerde; yalnız kalıcı public medya adresi, imzalı adres okunmaz). Görsel
 * yoksa `AvatarFallback` baş harfleri gösterir (`initials`).
 *
 * Avatar adın yanında duruyorsa süstür: `AvatarImage alt=""` ve `AvatarFallback aria-hidden`. Tek başına duruyorsa
 * `alt` adı söyler.
 */
export function Avatar({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      data-slot="avatar"
      className={cn(
        'relative inline-flex size-10 shrink-0 overflow-hidden rounded-full bg-muted',
        className,
      )}
      {...props}
    />
  );
}

export function AvatarImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <PublicImage
      src={src}
      alt={alt}
      className={cn('aspect-square size-full object-cover', className)}
    />
  );
}

export function AvatarFallback({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      data-slot="avatar-fallback"
      className={cn(
        'flex size-full items-center justify-center bg-secondary text-sm font-semibold text-secondary-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** Addan baş harfler: ilk iki sözcüğün ilk harfi, Türkçe büyük harf ("ılgaz işık" → "Iİ"). */
export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]!.toLocaleUpperCase('tr'))
    .join('');
}
