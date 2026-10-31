'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link } from '@/i18n/navigation';
import { adminQueryUsers } from '@/lib/api/generated/endpoints/identity/identity';
import {
  type AdminUserList,
  type AdminUserSummaryDTO,
  type QueryUsersInputBody,
  QueryUsersInputBodyStatus,
} from '@/lib/api/generated/model';
import { AdminQueryUsersBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { ADMIN_PATHS } from '@/lib/routes';

import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Kullanıcı arama (`adminQueryUsers`, POST gövdesi; BE-128/WEB-020; 03 §5.1 `identity.user.search`: destek, DPO, platform yöneticisi). Ölçüt tam
 * e-posta adresi ya da adın bir parçası (2–100 karakter; boş = hepsi, durum süzgeciyle). **KVKK:** ölçütler ve sonuçlar
 * yalnız bu bileşenin belleğindedir — adres çubuğuna, geçmişe, sorgu önbelleğine, tarayıcı deposuna yazılmaz; istek
 * dizgisine de girmez (ölçütler, `limit` ve imleç gövdede; erişim loglarına düşmez). Tarayıcı otomatik doldurması kapalı. Arama yalnız düğmeyle (Go her aramayı bulunan kişilerle denetim kaydına yazar, `search`
 * hız sınırı). Satırdan hesap özetine kimlikle (yol) gidilir; dönünce arama yeniden yapılır.
 */
const Q = AdminQueryUsersBody.shape;
const STATUSES = Object.values(QueryUsersInputBodyStatus);

const schema = z.object({
  q: blankAsUndefined(Q.q.unwrap().trim().optional()),
  status: blankAsUndefined(Q.status.unwrap().optional()),
});

type Search = { params: QueryUsersInputBody; first: AdminUserList; generation: number };

export function UserSearch() {
  const t = useTranslations('admin.users.search');
  const tStatus = useTranslations('admin.users.statuses');
  const guard = useStepUpGuard();
  const [search, setSearch] = useState<Search>();
  const form = useApiForm(schema, { q: '', status: '' });
  return (
    <>
      <SectionCard aria-labelledby="admin-user-search-title">
        <h2 id="admin-user-search-title">{t('title')}</h2>
        <ApiForm
          id="admin-user-search"
          form={form}
          labels={{ q: t('q'), status: t('status') }}
          submit={(values) =>
            guard(async () => {
              const params: QueryUsersInputBody = {
                ...(values.q ? { q: values.q } : {}),
                ...(values.status ? { status: values.status } : {}),
              };
              const first = okData(await adminQueryUsers({ ...params, limit: ADMIN_PAGE_SIZE }));
              return { params, first };
            })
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
          />
          <SelectField
            name="status"
            empty={t('anyStatus')}
            options={STATUSES.map((value) => ({ value, label: tStatus(value) }))}
          />
          <SubmitButton>{t('submit')}</SubmitButton>
        </ApiForm>
      </SectionCard>
      {search ? (
        <UserResults key={search.generation} params={search.params} first={search.first} />
      ) : null}
    </>
  );
}

function UserResults({ params, first }: { params: QueryUsersInputBody; first: AdminUserList }) {
  const t = useTranslations('admin.users.search');
  const tStatus = useTranslations('admin.users.statuses');
  const format = useFormatter();
  const pages = useCursorPages<AdminUserSummaryDTO>(first, (cursor) =>
    adminQueryUsers({ ...params, limit: ADMIN_PAGE_SIZE, cursor }),
  );
  return (
    <section aria-labelledby="admin-user-results-title" aria-live="polite">
      <h2 id="admin-user-results-title">{t('results')}</h2>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((u) => {
          const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || t('noName');
          return (
            <CardListItem key={u.user_id}>
              <Link href={ADMIN_PATHS.user(u.user_id)}>{name}</Link>
              {u.email ? ` · ${u.email}` : null}
              {' · '}
              {tStatus(u.status)}
              {' · '}
              {u.mfa_enabled ? t('mfaOn') : t('mfaOff')}
              {' · '}
              {t('createdAt', {
                date: format.dateTime(new Date(u.created_at), { dateStyle: 'medium' }),
              })}
            </CardListItem>
          );
        })}
      </CardList>
      <LoadMore pages={pages} />
    </section>
  );
}
