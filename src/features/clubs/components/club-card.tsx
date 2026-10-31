import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { CardListItem } from '@/components/ui/card-list';
import { PublicImage } from '@/features/public/components/public-image';
import { labelOr } from '@/features/public/labels';
import { clubPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import type { ClubCardView } from '../view';

/**
 * Kulüp kartı (`CardList` satırı): logo, ad bağlantısı, kategori ve (Go veriyorsa) üye sayısı. Kulüp listesi ve ana
 * sayfa ortak kullanır; liste sayfası takip düğmesini `children` ile ekler.
 */
export async function ClubCard({ club, children }: { club: ClubCardView; children?: ReactNode }) {
  const [t, categories] = await Promise.all([
    getTranslations('clubs'),
    getTranslations('clubs.categories'),
  ]);
  return (
    <CardListItem>
      <div className="flex items-start gap-3">
        {/* Logo adın yanında süstür (ad bağlantıda): boş alt metin. */}
        {club.logoUrl ? (
          <PublicImage
            src={club.logoUrl}
            alt=""
            className="size-12 shrink-0 rounded-md border object-cover"
          />
        ) : null}
        <div className="flex min-w-0 flex-col">
          <Link href={clubPath(club.slug)} className="font-semibold text-primary hover:underline">
            {club.name}
          </Link>
          <span className="text-sm text-muted-foreground">
            {labelOr(categories, club.category)}
            {club.memberCount !== null ? <> · {t('members', { count: club.memberCount })}</> : null}
          </span>
        </div>
      </div>
      {children}
    </CardListItem>
  );
}
