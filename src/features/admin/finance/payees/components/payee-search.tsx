'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link } from '@/i18n/navigation';
import { adminQueryPayees } from '@/lib/api/generated/endpoints/parties/parties';
import { AdminQueryPayeesBody } from '@/lib/api/generated/zod/parties/parties.zod';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { ADMIN_PATHS } from '@/lib/routes';

import { ADMIN_PAGE_SIZE } from '../../../list';
import { mapPage, type PayeeSearchRow, toPayeeSearchRow } from '../../view';

/**
 * Bütün kuruluşların alacaklıları (`adminQueryPayees` POST gövdesi, BE-129; 03 §5.13 `parties.payee.list` admin yüzeyi
 * pad + fin). Satır: hukuki tarafın unvanı, kuruluşun adı ve türü, durum (`toPayeeSearchRow`; hesap ve vergi bilgisi
 * istemciye gitmez). Satır ya alacaklı sayfasına bağlantıdır ya da (`onPick`) seçim düğmesi (alacak tahsilatı).
 */
export type PayeeSearchBody = Omit<Parameters<typeof adminQueryPayees>[0], 'limit' | 'cursor'>;

export type PayeePick = { label: string; onPick: (row: PayeeSearchRow) => void };

async function payeePage(
  body: PayeeSearchBody,
  cursor?: string,
): Promise<CursorPage<PayeeSearchRow>> {
  const page = okData(
    await adminQueryPayees({ ...body, limit: ADMIN_PAGE_SIZE, ...(cursor ? { cursor } : {}) }),
  );
  return mapPage(page, toPayeeSearchRow);
}

export function PayeeListView({
  params,
  first,
  pick,
}: {
  params: PayeeSearchBody;
  first: CursorPage<PayeeSearchRow>;
  pick?: PayeePick;
}) {
  const t = useTranslations('admin.finance.payees');
  const tStatus = useTranslations('payees.statuses');
  const tKind = useTranslations('admin.orgKinds');
  const pages = useCursorPages<PayeeSearchRow>(first, async (cursor) => ({
    status: 200,
    data: await payeePage(params, cursor),
  }));
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((p) => (
          <CardListItem key={p.payee_id}>
            <p>
              {pick ? (
                p.title
              ) : (
                <Link href={ADMIN_PATHS.finance.payee(p.org_id, p.payee_id)}>{p.title}</Link>
              )}
              {' · '}
              {t('org', {
                name: p.org_name,
                kind: tKind.has(p.org_kind) ? tKind(p.org_kind) : p.org_kind,
              })}
              {' · '}
              {tStatus(p.status)}
              {pick ? (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={() => pick.onPick(p)}
                    className={buttonVariants({ variant: 'outline' })}
                  >
                    {pick.label}
                  </button>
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

/**
 * Alacaklı arama: hukuki tarafın unvanından bir parça (2–100) ya da tam 10 haneli vergi numarası. **KVKK:** şahıs
 * şirketi unvanı kişi adıdır: ölçüt ve sonuçlar yalnız bu bileşenin belleğinde (adres, geçmiş, önbellek, istek dizgisi
 * yok), arama yalnız düğmeyle.
 */
const Q = AdminQueryPayeesBody.shape;
const searchSchema = z.object({ q: Q.q.unwrap().trim().min(2) });

type Search = { q: string; first: CursorPage<PayeeSearchRow>; generation: number };

export function PayeeSearch({ id, pick }: { id: string; pick?: PayeePick }) {
  const t = useTranslations('admin.finance.payees.search');
  const guard = useStepUpGuard();
  const [search, setSearch] = useState<Search>();
  const form = useApiForm(searchSchema, { q: '' });
  return (
    <>
      <SectionCard aria-labelledby={`${id}-title`}>
        <h2 id={`${id}-title`}>{t('title')}</h2>
        <ApiForm
          id={id}
          form={form}
          labels={{ q: t('q') }}
          submit={(values) =>
            guard(async () => ({ q: values.q, first: await payeePage({ q: values.q }) }))
          }
          onSuccess={(result) =>
            setSearch((s) => ({ ...result, generation: (s?.generation ?? 0) + 1 }))
          }
        >
          <TextField
            name="q"
            hint={t('qHint')}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
            required
          />
          <SubmitButton>{t('submit')}</SubmitButton>
        </ApiForm>
      </SectionCard>
      {search ? (
        <SectionCard aria-labelledby={`${id}-results`} aria-live="polite">
          <h2 id={`${id}-results`}>{t('results')}</h2>
          <PayeeListView
            key={search.generation}
            params={{ q: search.q }}
            first={search.first}
            pick={pick}
          />
        </SectionCard>
      ) : null}
    </>
  );
}
