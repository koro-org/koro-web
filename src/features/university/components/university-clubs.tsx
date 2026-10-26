'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { PublicImage } from '@/features/public/components/public-image';
import { labelOr } from '@/features/public/labels';
import { publicMediaUrl } from '@/features/public/media';
import { clubPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { listClubs } from '@/lib/api/generated/endpoints/directory/directory';
import type { ClubCardDTO, ClubCardList, ListClubsClaimed } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';

/**
 * Üniversitenin kulüpleri (WEB-014; public katalog `listClubs?university_id`, ad sırası). Go'nun herkese açık verisi:
 * sahiplenilmiş mi, kategori, üye sayısı (10'un altında ya da hassas kulüpte yok). Hassas kulübün üyeliği hiçbir yolda
 * üniversiteye açılmaz (03 Y2); temsilcinin kulüpler üzerinde Go'da başka bir yetkisi yoktur (yalnız sahiplik talebi
 * kararı ve teklif onayı). Kulüp adı public sayfaya bağlanır; logo yalnız kalıcı public adres (BE-126
 * `logo_public_url`, public medya origin'indeyse; `mediaOrigin` sunucunun `KORO_PUBLIC_MEDIA_ORIGIN`'i).
 */
export function UniversityClubList({
  universityId,
  claimed,
  first,
  mediaOrigin,
}: {
  universityId: string;
  claimed?: ListClubsClaimed;
  first: ClubCardList;
  mediaOrigin?: string;
}) {
  const t = useTranslations('university.clubs');
  const tClubs = useTranslations('clubs');
  const categories = useTranslations('clubs.categories');
  const pages = useCursorPages<ClubCardDTO>(first, (cursor) =>
    listClubs({
      university_id: universityId,
      ...(claimed ? { claimed } : {}),
      sort: 'name',
      limit: ORG_PAGE_SIZE,
      cursor,
    }),
  );
  if (pages.items.length === 0) return <p>{t('empty')}</p>;
  return (
    <>
      <ul>
        {pages.items.map((c) => {
          const logo = publicMediaUrl(c.logo_public_url, mediaOrigin);
          return (
            <li key={c.club_id}>
              {logo ? <PublicImage src={logo} alt="" /> : null}
              <Link href={clubPath(c.slug)}>{c.name}</Link> · {labelOr(categories, c.category)} ·{' '}
              {t(`claimStates.${c.claim_status}`)}
              {c.membership_private ? (
                <> · {t('membershipPrivate')}</>
              ) : c.member_count !== null ? (
                <> · {tClubs('members', { count: c.member_count })}</>
              ) : null}
            </li>
          );
        })}
      </ul>
      <LoadMore pages={pages} />
    </>
  );
}
