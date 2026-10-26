'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { Link } from '@/i18n/navigation';
import { listUniversities } from '@/lib/api/generated/endpoints/directory/directory';
import type {
  ListUniversitiesParams,
  UniversityCardDTO,
  UniversityList,
} from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ADMIN_PATHS } from '@/lib/routes';

import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Üniversiteler (`listUniversities`; public dizin, yalnız **etkin** olanlar — etkin olmayanlar için yönetim listesi yok:
 * BE önerisi). Yönetim sayfası güncel veriyi görsün diye önbelleksiz okunur; devamı istemcide aynı süzgeçle.
 */
export function UniversityListView({
  params,
  first,
}: {
  params: ListUniversitiesParams;
  first: UniversityList;
}) {
  const t = useTranslations('admin.universities');
  const tTypes = useTranslations('university.overview.types');
  const pages = useCursorPages<UniversityCardDTO>(first, (cursor) =>
    listUniversities({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <p>{t('empty')}</p>;
  return (
    <>
      <ul>
        {pages.items.map((u) => (
          <li key={u.university_id}>
            <Link href={ADMIN_PATHS.university(u.university_id)}>{u.name}</Link>
            {u.short_name ? ` (${u.short_name})` : null} · {u.city} · {tTypes(u.type)}
          </li>
        ))}
      </ul>
      <LoadMore pages={pages} />
    </>
  );
}
