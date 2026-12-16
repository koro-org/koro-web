import { BadgeCheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Amblem } from '@/components/koro/kulup-karti';
import { clubPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import type { ClubCardView } from '../view';

/**
 * Kulüp listesi kartı (koro-design S1 `koro-kulup--liste`, B6; WEB-112): açık mavi kart, 56 px amblem (logo ya da
 * baş harfler), ad (sahiplenilmişse doğrulama tiki, 07 §6.3), alt satırda kategori çipi + üniversitenin kısa adı.
 * Kartın tamamı bağlantı; listede eylem düğmesi yok (prototip). Kulüpler sayfası, ana sayfa ve üniversite sayfası
 * aynı kartı kullanır (WEB-119). Prototipteki kısa açıklama satırı çizilmez: kart DTO'sunda açıklama yok.
 */
export function ClubListCard({
  club,
  category,
  university,
  headingLevel = 2,
}: {
  club: ClubCardView;
  /** Çevrilmiş kategori etiketi. */
  category: string;
  /** Üniversitenin kısa adı; bilinmiyorsa yok. */
  university?: string;
  /** Liste sayfasında `h2`; ana sayfa ve üniversite sayfasının "Kulüpler" bölümünde `h3`. */
  headingLevel?: 2 | 3;
}) {
  const t = useTranslations('koro.club');
  const Heading = headingLevel === 2 ? 'h2' : 'h3';
  return (
    <article
      data-slot="kulup-liste-karti"
      className="relative flex h-full min-w-0 flex-col gap-3 rounded-koro-kart bg-muted p-6 text-foreground has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring"
    >
      <Amblem
        name={club.name}
        seed={club.orgId}
        logoUrl={club.logoUrl}
        className="size-14 rounded-2xl border-0 text-xl"
      />
      <div className="flex min-w-0 flex-wrap items-center gap-2.5">
        <Heading className="my-0 min-w-0 text-lg leading-6 font-bold tracking-[-0.01em] break-words">
          <Link
            href={clubPath(club.slug)}
            data-card-link=""
            className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline hover:decoration-[1.5px] focus-visible:outline-none"
          >
            {club.name}
          </Link>
        </Heading>
        {club.claimed ? (
          <BadgeCheckIcon
            role="img"
            aria-label={t('verified')}
            className="size-5 shrink-0 text-primary"
          />
        ) : null}
      </div>
      <p className="m-0 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
        <span className="rounded-full bg-card px-2.5 py-1 text-[13px] font-semibold text-foreground">
          {category}
        </span>
        {university ? <span>{university}</span> : null}
      </p>
    </article>
  );
}
