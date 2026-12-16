'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { type FormEvent, useId, useState } from 'react';

import { ClientForm, ClientSubmitButton } from '@/components/forms/client-form';
import { LoadMore } from '@/components/load-more';
import { BosDurum } from '@/components/koro/bos-durum';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { buttonVariants } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { fieldClasses } from '@/components/ui/field';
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
import { cn } from '@/lib/utils';

const col = createDataTableColumnHelper<StudentL3CardDTO>();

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
      <ClientForm
        role="search"
        aria-label={t('searchLabel')}
        onSubmit={(event) => void search(event)}
        className="flex max-w-120 flex-col gap-1.5"
      >
        <label htmlFor={inputId} className="panel-baslik-3">
          {t('search')}
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            name="q"
            type="search"
            autoComplete="off"
            maxLength={queryCompanyGrantedStudentsBodyQMax}
            aria-describedby={`${inputId}-yardim`}
            className={cn(fieldClasses.control, 'rounded-[10px]')}
          />
          <ClientSubmitButton busy={pending}>
            {pending ? t('searching') : t('searchSubmit')}
          </ClientSubmitButton>
        </div>
        <span id={`${inputId}-yardim`} className={ikincilClassName}>
          {t('searchHint')}
        </span>
        {errorKey ? (
          <p role="alert" className="m-0 text-sm font-medium text-destructive">
            {tk(errorKey)}
          </p>
        ) : null}
      </ClientForm>
      <Results key={result.q ?? ''} orgId={orgId} q={result.q} first={result.first} />
    </>
  );
}

function Results({ orgId, q, first }: { orgId: string; q?: string; first: StudentL3CardList }) {
  const t = useTranslations('companyStudents.list');
  const format = useFormatter();
  const pages = useCursorPages(first, (cursor) =>
    queryCompanyGrantedStudents(orgId, { ...(q ? { q } : {}), limit: ORG_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) {
    const paths = orgPanelPaths('company', orgId).company;
    return (
      <div role="status">
        {q ? (
          <BosDurum kind="no-results" title={t('noMatch')} />
        ) : (
          <BosDurum
            kind="start"
            title={t('empty')}
            description={t('emptyBody')}
            action={
              <Link
                href={paths.discovery}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                {t('discoveryLink')}
              </Link>
            }
          />
        )}
      </div>
    );
  }
  const columns = [
    col.accessor((s) => `${s.first_name} ${s.last_name}`, {
      id: 'name',
      header: t('columns.name'),
      meta: { rowHeader: true },
      cell: (c) => (
        <Link
          href={orgPanelPaths('company', orgId).company.student(c.row.original.user_id)}
          className="font-semibold"
        >
          {c.getValue()}
        </Link>
      ),
    }),
    col.accessor('class_year', {
      header: t('columns.classYear'),
      cell: (c) => (c.getValue() ? t('classYear', { year: c.getValue()! }) : '—'),
    }),
    col.accessor((s) => s.department?.name ?? '', {
      id: 'department',
      header: t('columns.department'),
      cell: (c) => c.getValue() || '—',
    }),
    col.accessor((s) => s.university.name, { id: 'university', header: t('columns.university') }),
    col.accessor('granted_at', {
      header: t('columns.grantedAt'),
      cell: (c) => (
        <time dateTime={c.getValue()} className="whitespace-nowrap">
          {format.dateTime(new Date(c.getValue()), { dateStyle: 'long' })}
        </time>
      ),
    }),
  ];
  return (
    <>
      <DataTable
        caption={t('caption')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(s) => s.user_id}
        rowLabel={(s) => `${s.first_name} ${s.last_name}`}
        columnToggle={false}
      />
      <LoadMore pages={pages} />
    </>
  );
}
