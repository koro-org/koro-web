'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import {
  adminDeleteEmailSuppression,
  adminQueryEmailSuppressions,
} from '@/lib/api/generated/endpoints/notify/notify';
import type {
  AdminQuerySuppressionsInputBody,
  SuppressionDTO,
  SuppressionList,
} from '@/lib/api/generated/model';
import { AdminQueryEmailSuppressionsBody } from '@/lib/api/generated/zod/notify/notify.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';

import { breakGlassHeaders, breakGlassSchema, EMPTY_BREAK_GLASS } from '../../break-glass';
import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * E-posta bastırma listesi (`adminQueryEmailSuppressions` POST gövdesi, BE-128; `adminDeleteEmailSuppression`; 03 §5.19
 * `notify.suppression.manage`: destek + pad, **break-glass**). Go adresleri yalnız kör dizin olarak tutar: arama tam
 * adresle (saklanmaz), sonuçta adres yok. Her okuma ve kaldırma gerekçeyle denetlenir; gerekçe ilgili kişiye
 * gösterilebilir. **KVKK:** adres, gerekçe ve sonuçlar yalnız bu bileşenin belleğinde (adres çubuğu, geçmiş, önbellek,
 * tarayıcı deposu, istek dizgisi yok: adres, `limit` ve imleç gövdede; otomatik doldurma kapalı). Kaldırma aynı gerekçeyle yapılır ve onay adımı ister: adres yeniden
 * e-posta alabilir.
 */
const Q = AdminQueryEmailSuppressionsBody.shape;

const schema = breakGlassSchema().extend({ email: blankAsUndefined(Q.email) });

type Search = {
  params: AdminQuerySuppressionsInputBody;
  headers: Record<string, string>;
  first: SuppressionList;
  generation: number;
};

export function EmailSuppressions() {
  const t = useTranslations('admin.suppressions');
  const tBreakGlass = useTranslations('admin.breakGlass');
  const guard = useStepUpGuard();
  const [search, setSearch] = useState<Search>();
  const form = useApiForm(schema, { ...EMPTY_BREAK_GLASS, email: '' });
  return (
    <>
      <SectionCard aria-labelledby="admin-suppression-search-title">
        <h2 id="admin-suppression-search-title">{t('searchTitle')}</h2>
        <ApiForm
          id="admin-suppression-search"
          form={form}
          labels={{
            email: t('email'),
            reason: tBreakGlass('reason'),
            ticket_ref: tBreakGlass('ticketRef'),
          }}
          submit={({ email, ...access }) =>
            guard(async () => {
              setSearch(undefined);
              const headers = breakGlassHeaders(access);
              const params: AdminQuerySuppressionsInputBody = email ? { email } : {};
              const first = okData(
                await adminQueryEmailSuppressions(
                  { ...params, limit: ADMIN_PAGE_SIZE },
                  { headers },
                ),
              );
              return { params, headers, first };
            })
          }
          onSuccess={(result) =>
            setSearch((s) => ({ ...result, generation: (s?.generation ?? 0) + 1 }))
          }
        >
          <TextField
            name="email"
            type="email"
            hint={t('emailHint')}
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="off"
          />
          <TextField name="reason" hint={tBreakGlass('reasonHint')} autoComplete="off" required />
          <TextField name="ticket_ref" hint={tBreakGlass('ticketRefHint')} autoComplete="off" />
          <SubmitButton>{t('submit')}</SubmitButton>
        </ApiForm>
      </SectionCard>
      {search ? <SuppressionResults key={search.generation} search={search} /> : null}
    </>
  );
}

function SuppressionResults({ search }: { search: Search }) {
  const t = useTranslations('admin.suppressions');
  const format = useFormatter();
  const [removed, setRemoved] = useState<readonly string[]>([]);
  const pages = useCursorPages<SuppressionDTO>(search.first, (cursor) =>
    adminQueryEmailSuppressions(
      { ...search.params, limit: ADMIN_PAGE_SIZE, cursor },
      { headers: search.headers },
    ),
  );
  const items = pages.items.filter((s) => !removed.includes(s.suppression_id));
  return (
    <section aria-labelledby="admin-suppression-results-title" aria-live="polite">
      <h2 id="admin-suppression-results-title">{t('results')}</h2>
      <p role="status" className="text-sm font-medium text-success">
        {removed.length > 0 ? t('removed', { count: removed.length }) : null}
      </p>
      {items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {items.map((s) => (
          <CardListItem key={s.suppression_id}>
            <p>
              <time dateTime={s.created_at}>
                {format.dateTime(new Date(s.created_at), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </time>
              {' · '}
              {t(`reasons.${s.reason}`)} · {t(`sources.${s.source}`)}
            </p>{' '}
            <ActionButton
              run={async () =>
                okData(
                  await adminDeleteEmailSuppression(s.suppression_id, { headers: search.headers }),
                )
              }
              confirm={t('removeConfirm')}
              onDone={() => setRemoved((r) => [...r, s.suppression_id])}
            >
              {t('remove')}
            </ActionButton>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </section>
  );
}
