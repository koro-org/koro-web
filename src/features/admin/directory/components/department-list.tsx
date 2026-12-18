'use client';

import { useTranslations } from 'next-intl';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { listDepartments } from '@/lib/api/generated/endpoints/directory/directory';
import type { DepartmentDTO, DepartmentList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';

import { ADMIN_PAGE_SIZE } from '../../list';

/** Üniversitenin bölümleri (`listDepartments`; public dizin, önbelleksiz okunur). Fakülte adı üniversiteden eşlenir. */
export function DepartmentListView({
  universityId,
  first,
  faculties,
}: {
  universityId: string;
  first: DepartmentList;
  faculties: Readonly<Record<string, string>>;
}) {
  const t = useTranslations('admin.universities.departments');
  const tDegree = useTranslations('profile.degreeLevels');
  const pages = useCursorPages<DepartmentDTO>(first, (cursor) =>
    listDepartments(universityId, { limit: ADMIN_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((d) => (
          <CardListItem key={d.department_id}>
            <p>
              {d.name} · {tDegree(d.degree_level)}
              {d.faculty_id && faculties[d.faculty_id] ? ` · ${faculties[d.faculty_id]}` : null}
              {d.duration_years ? ` · ${t('years', { count: d.duration_years })}` : null}
              {d.yok_program_code ? (
                <>
                  {' · '}
                  <code>{d.yok_program_code}</code>
                </>
              ) : null}
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
