'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type FormEvent, useId, useState } from 'react';

import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import { queryCompanyGrantedStudents } from '@/lib/api/generated/endpoints/students/students';
import type { StudentL3CardDTO, StudentL3CardList } from '@/lib/api/generated/model';
import { queryCompanyGrantedStudentsBodyQMax } from '@/lib/api/generated/zod/students/students.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Şirkete düzey 3 erişim izni veren öğrenciler (`queryCompanyGrantedStudents`, POST gövdesi; WEB-013, BE-046, BE-128): ad, üniversite, bölüm,
 * sınıf, izin tarihi. **KVKK:** ilk sayfa sunucuda önbelleksiz; ada göre arama (kişisel veri) adres çubuğuna ve istek
 * dizgisine yazılmaz (ad, `limit`, imleç gövdede), yalnız bu bileşenin belleğinde (ham istek, sorgu önbelleği yok). Avatar imzalı kısa ömürlü adres: gösterilmez.
 */
export function StudentListView({ orgId, first }: { orgId: string; first: StudentL3CardList }) {
  const t = useTranslations('companyStudents.list');
  const { tk, has } = useKeyTranslator();
  const inputId = useId();
  const [result, setResult] = useState<{ q?: string; first: StudentL3CardList }>({ first });
  const [pending, setPending] = useState(false);
  const [errorKey, setErrorKey] = useState<string>();

  const search = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const q = String(new FormData(event.currentTarget).get('q') ?? '').trim() || undefined;
    setPending(true);
    setErrorKey(undefined);
    try {
      const page = okData(
        await queryCompanyGrantedStudents(orgId, { ...(q ? { q } : {}), limit: ORG_PAGE_SIZE }),
      );
      setResult({ q, first: page });
    } catch (error) {
      setErrorKey(problemMessageKey(error, has));
    } finally {
      setPending(false);
    }
  };

  return (
    <>
      <form role="search" onSubmit={(event) => void search(event)}>
        <label htmlFor={inputId}>{t('search')}</label>
        <input
          id={inputId}
          name="q"
          type="search"
          autoComplete="off"
          maxLength={queryCompanyGrantedStudentsBodyQMax}
        />
        <button type="submit" aria-disabled={pending || undefined} className={buttonVariants()}>
          {pending ? t('searching') : t('searchSubmit')}
        </button>
        {errorKey ? <p role="alert">{tk(errorKey)}</p> : null}
      </form>
      <Results key={result.q ?? ''} orgId={orgId} q={result.q} first={result.first} />
    </>
  );
}

function Results({ orgId, q, first }: { orgId: string; q?: string; first: StudentL3CardList }) {
  const t = useTranslations('companyStudents.list');
  const pages = useCursorPages(first, (cursor) =>
    queryCompanyGrantedStudents(orgId, { ...(q ? { q } : {}), limit: ORG_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) {
    return (
      <div role="status">
        <EmptyState title={q ? t('noMatch') : t('empty')} />
      </div>
    );
  }
  return (
    <>
      <CardList>
        {pages.items.map((s) => (
          <CardListItem key={s.user_id}>
            <StudentRow orgId={orgId} student={s} />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function StudentRow({ orgId, student: s }: { orgId: string; student: StudentL3CardDTO }) {
  const t = useTranslations('companyStudents.list');
  const format = useFormatter();
  return (
    <>
      <p>
        <Link href={orgPanelPaths('company', orgId).company.student(s.user_id)}>
          {s.first_name} {s.last_name}
        </Link>
      </p>
      <p>
        {[
          s.university.name,
          s.department?.name,
          s.class_year ? t('classYear', { year: s.class_year }) : undefined,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p>
        {t('grantedAt', { date: format.dateTime(new Date(s.granted_at), { dateStyle: 'medium' }) })}
      </p>
    </>
  );
}
