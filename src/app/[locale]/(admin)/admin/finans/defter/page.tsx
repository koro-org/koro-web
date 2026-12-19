import { getTranslations } from 'next-intl/server';

import { AdminPage } from '@/features/admin/components/admin-page';
import {
  LedgerFilterForm,
  LedgerListView,
} from '@/features/admin/finance/ledger/components/ledger-list';
import {
  dayParam,
  FROM_PARAM,
  idParam,
  RECORD_PARAM,
  REF_TYPE_PARAM,
  TO_PARAM,
} from '@/features/admin/finance/model';
import { ADMIN_PAGE_SIZE, KIND_PARAM } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams } from '@/features/org/list';
import {
  type adminListLedgerTransactionsResponse,
  getAdminListLedgerTransactionsUrl,
} from '@/lib/api/generated/endpoints/ledger/ledger';
import {
  AdminListLedgerTransactionsKind,
  type AdminListLedgerTransactionsParams,
  AdminListLedgerTransactionsRefType,
} from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('ledger');

const KINDS = Object.values(AdminListLedgerTransactionsKind);
const REF_TYPES = Object.values(AdminListLedgerTransactionsRefType);

/**
 * Defter (WEB-017; `adminListLedgerTransactions`): işlem türü ve kaynak türü süzgeci (Go enum'u), kayıt kimliği ve
 * `YYYY-MM-DD` tarih aralığı (İstanbul gün sınırı Go'da) adreste; kişisel veri yok.
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const kind = enumParam(search, KIND_PARAM, KINDS);
    const refType = enumParam(search, REF_TYPE_PARAM, REF_TYPES);
    const record = idParam(search, RECORD_PARAM);
    const from = dayParam(search, FROM_PARAM);
    const to = dayParam(search, TO_PARAM);
    const query: AdminListLedgerTransactionsParams = {
      ...(kind ? { kind } : {}),
      ...(refType ? { ref_type: refType } : {}),
      ...(record ? { ref_id: record } : {}),
      ...(from ? { occurred_from: from } : {}),
      ...(to ? { occurred_to: to } : {}),
    };
    const [t, tKind, tRef, list] = await Promise.all([
      getTranslations('admin.finance.ledger'),
      getTranslations('admin.finance.ledger.kinds'),
      getTranslations('admin.finance.ledger.refTypes'),
      fetchMine<adminListLedgerTransactionsResponse>(
        getAdminListLedgerTransactionsUrl({ ...query, limit: ADMIN_PAGE_SIZE }),
      ),
    ]);
    const current = {
      [KIND_PARAM]: kind,
      [REF_TYPE_PARAM]: refType,
      [RECORD_PARAM]: record,
      [FROM_PARAM]: from,
      [TO_PARAM]: to,
    };
    return (
      <AdminPage title={t('title')} intro={t('intro')}>
        <FilterNav
          label={t('kindFilter')}
          path={ADMIN_PATHS.finance.ledger}
          name={KIND_PARAM}
          current={kind}
          query={current}
          options={[
            { label: t('allKinds') },
            ...KINDS.map((value) => ({ value, label: tKind(value) })),
          ]}
        />
        <FilterNav
          label={t('refFilter')}
          path={ADMIN_PATHS.finance.ledger}
          name={REF_TYPE_PARAM}
          current={refType}
          query={current}
          options={[
            { label: t('allRefs') },
            ...REF_TYPES.map((value) => ({ value, label: tRef(value) })),
          ]}
        />
        <LedgerFilterForm
          key={JSON.stringify(current)}
          query={{ from, to, record, enums: { [KIND_PARAM]: kind, [REF_TYPE_PARAM]: refType } }}
        />
        <LedgerListView key={JSON.stringify(query)} params={query} first={list} />
      </AdminPage>
    );
  });
}
