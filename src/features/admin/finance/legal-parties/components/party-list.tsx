'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link } from '@/i18n/navigation';
import { adminQueryLegalParties } from '@/lib/api/generated/endpoints/parties/parties';
import type { LegalPartyList } from '@/lib/api/generated/model';
import { AdminQueryLegalPartiesBody } from '@/lib/api/generated/zod/parties/parties.zod';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';
import { ADMIN_PATHS } from '@/lib/routes';

import { ADMIN_PAGE_SIZE } from '../../../list';
import { type PartyRow, toPartyRow } from '../../view';

/**
 * Hukuki taraflar (`adminQueryLegalParties` POST gövdesi, BE-128; en yeni önce; 03 §5.13 `parties.legal_party.*` pad + fin; WEB-017). Bu
 * yüzeyde vergi numarası maskesizdir (Go). Satır: unvan, tür, yasal biçim, durum; ayrıntı ve belgeler taraf
 * sayfasında. Liste satırı yalnız gösterilen alanları taşır (adres, e-posta, telefon, belgeler istemciye gitmez).
 */
export type PartySearchBody = Parameters<typeof adminQueryLegalParties>[0];

async function partyPage(
  params: PartySearchBody,
): Promise<{ status: number; data: CursorPage<PartyRow> }> {
  const page = okData(await adminQueryLegalParties({ ...params, limit: ADMIN_PAGE_SIZE }));
  return {
    status: 200,
    data: { items: page.items.map(toPartyRow), next_cursor: page.next_cursor },
  };
}

export function PartyListView({
  params,
  first,
}: {
  params: PartySearchBody;
  first: CursorPage<PartyRow>;
}) {
  const t = useTranslations('admin.finance.legalParties');
  const tKind = useTranslations('legalParties.kinds');
  const tType = useTranslations('legalParties.legalTypes');
  const tStatus = useTranslations('legalParties.statuses');
  const pages = useCursorPages<PartyRow>(first, (cursor) => partyPage({ ...params, cursor }));
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((p) => (
          <CardListItem key={p.party_id}>
            <p>
              <Link href={ADMIN_PATHS.finance.legalParty(p.party_id)}>{p.title}</Link>
              {' · '}
              {tKind(p.kind)} · {tType(p.legal_type)} · {tStatus(p.status)}
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

/**
 * Taraf arama: unvanın bir parçası (2–100) ya da tam 10 haneli vergi numarası. **KVKK:** şahıs şirketinin unvanı kişi
 * adıdır: ölçüt ve sonuçlar yalnız bu bileşenin belleğinde (adres, geçmiş, önbellek, istek dizgisi yok), arama yalnız
 * düğmeyle.
 */
const Q = AdminQueryLegalPartiesBody.shape;
const searchSchema = z.object({ q: Q.q.unwrap().trim().min(2) });

type Search = { q: string; first: LegalPartyList; generation: number };

export function PartySearch() {
  const t = useTranslations('admin.finance.legalParties.search');
  const guard = useStepUpGuard();
  const [search, setSearch] = useState<Search>();
  const form = useApiForm(searchSchema, { q: '' });
  return (
    <>
      <SectionCard aria-labelledby="party-search-title">
        <h2 id="party-search-title">{t('title')}</h2>
        <ApiForm
          id="party-search"
          form={form}
          labels={{ q: t('q') }}
          submit={(values) =>
            guard(async () => ({
              q: values.q,
              first: okData(await adminQueryLegalParties({ q: values.q, limit: ADMIN_PAGE_SIZE })),
            }))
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
        <SectionCard aria-labelledby="party-results-title" aria-live="polite">
          <h2 id="party-results-title">{t('results')}</h2>
          <PartyListView
            key={search.generation}
            params={{ q: search.q }}
            first={{
              items: search.first.items.map(toPartyRow),
              next_cursor: search.first.next_cursor,
            }}
          />
        </SectionCard>
      ) : null}
    </>
  );
}
