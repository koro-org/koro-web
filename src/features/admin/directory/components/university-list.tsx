'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link } from '@/i18n/navigation';
import { adminListUniversities } from '@/lib/api/generated/endpoints/directory/directory';
import type {
  AdminListUniversitiesParams,
  AdminUniversityCardDTO,
  AdminUniversityList,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ADMIN_PATHS } from '@/lib/routes';

import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Üniversiteler (`adminListUniversities`, BE-128; etkin olmayanlar dahil, YÖK kodu ve etkinlik bilgisiyle). Yönetim
 * sayfası güncel veriyi görsün diye önbelleksiz okunur; devamı istemcide aynı süzgeçle.
 */
export function UniversityListView({
  params,
  first,
}: {
  params: AdminListUniversitiesParams;
  first: AdminUniversityList;
}) {
  const t = useTranslations('admin.universities');
  const tTypes = useTranslations('university.overview.types');
  const pages = useCursorPages<AdminUniversityCardDTO>(first, (cursor) =>
    adminListUniversities({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((u) => (
          <CardListItem key={u.university_id}>
            <p>
              <Link href={ADMIN_PATHS.university(u.university_id)}>{u.name}</Link>
              {u.short_name ? ` (${u.short_name})` : null} · {u.city} · {tTypes(u.type)} ·{' '}
              {t('yokCodeShort')} <code>{u.yok_code}</code>
              {u.is_active ? null : ` · ${t('inactive')}`}
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
