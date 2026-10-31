import type { ReactNode } from 'react';

import { PublicImage } from './public-image';

/**
 * Public kuruluş/etkinlik sayfasının başı (WEB-048b): logo (varsa), başlık, alt satır ve rozetler. Dar ekranda logo
 * başlığın üstünde değil yanında küçük kalır; uzun ad sarar.
 */
export function ProfileHeader({
  title,
  logo,
  subtitle,
  badges,
}: {
  title: ReactNode;
  logo?: { src: string; alt: string };
  subtitle?: ReactNode;
  badges?: ReactNode;
}) {
  return (
    <header className="mb-6 flex items-start gap-4">
      {logo ? (
        <PublicImage
          src={logo.src}
          alt={logo.alt}
          className="size-16 shrink-0 rounded-lg border bg-card object-cover sm:size-20"
        />
      ) : null}
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="mb-0">{title}</h1>
        {subtitle ? <p className="text-muted-foreground">{subtitle}</p> : null}
        {badges ? <div className="flex flex-wrap gap-2">{badges}</div> : null}
      </div>
    </header>
  );
}
