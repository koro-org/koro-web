import { getTranslations } from 'next-intl/server';

import { KulupKarti } from '@/components/koro/kulup-karti';
import { OrgActions } from '@/features/follows/components/org-actions';
import { labelOr } from '@/features/public/labels';
import { cn } from '@/lib/utils';

import { type ClubCardView, toKulupKarti } from '../view';

/**
 * Kulüp kartı ızgarası (WEB-100; `KulupKarti`): `/kulupler` ve üniversite sayfası. Kartta tek eylem "Takip et"
 * (`followReturnPath` verilince; okurun durumu önbellek dışı delikte, sayfa başına tek toplu çağrı `pageOrgIds`).
 * Üniversite adı yalnız birden çok üniversitenin kulübü listelenirken (`universityNames`).
 */
export async function ClubGrid({
  clubs,
  universityNames,
  followReturnPath,
  headingLevel = 2,
  className,
}: {
  clubs: readonly ClubCardView[];
  universityNames?: ReadonlyMap<string, string>;
  followReturnPath?: string;
  headingLevel?: 2 | 3 | 4;
  className?: string;
}) {
  const categories = await getTranslations('clubs.categories');
  const orgIds = clubs.map((c) => c.orgId);
  return (
    <ul
      className={cn(
        'm-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3',
        className,
      )}
    >
      {clubs.map((club) => (
        <li key={club.orgId} className="flex min-w-0">
          <KulupKarti
            className="w-full"
            headingLevel={headingLevel}
            club={toKulupKarti(club, {
              category: labelOr(categories, club.category),
              university: universityNames?.get(club.universityId),
            })}
            action={
              followReturnPath ? (
                <OrgActions
                  orgId={club.orgId}
                  joinable={false}
                  returnPath={followReturnPath}
                  pageOrgIds={orgIds}
                />
              ) : undefined
            }
          />
        </li>
      ))}
    </ul>
  );
}
