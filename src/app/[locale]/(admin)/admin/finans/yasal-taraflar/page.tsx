import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { AdminPage } from '@/features/admin/components/admin-page';
import {
  PartyListView,
  PartySearch,
  type PartySearchBody,
} from '@/features/admin/finance/legal-parties/components/party-list';
import { mapPage, toPartyRow } from '@/features/admin/finance/view';
import { ADMIN_PAGE_SIZE, KIND_PARAM } from '@/features/admin/list';
import { adminTitle } from '@/features/admin/metadata';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { FilterNav } from '@/features/org/components/filter-nav';
import { enumParam, type SearchParams, STATUS_PARAM } from '@/features/org/list';
import { Link } from '@/i18n/navigation';
import {
  type adminQueryLegalPartiesResponse,
  getAdminQueryLegalPartiesUrl,
} from '@/lib/api/generated/endpoints/parties/parties';
import { AdminQueryLegalPartiesBody } from '@/lib/api/generated/zod/parties/parties.zod';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('legalParties');

const KINDS = AdminQueryLegalPartiesBody.shape.kind.unwrap().options;
const STATUSES = AdminQueryLegalPartiesBody.shape.status.unwrap().options;

/**
 * Hukuki taraflar (WEB-017; `adminQueryLegalParties` POST gövdesi, BE-128): tür ve durum süzgeci adreste (Go enum'u),
 * unvan/vergi numarası araması bellekte (`PartySearch`). Liste satırı yalnız unvan + enum'ları taşır (`toPartyRow`).
 */
export default async function Page({
  params,
  searchParams,
}: AdminRouteParams & { searchParams: Promise<SearchParams> }) {
  await openAdminPage(params);
  return guardAdminPage(async () => {
    const search = await searchParams;
    const kind = enumParam(search, KIND_PARAM, KINDS);
    const status = enumParam(search, STATUS_PARAM, STATUSES);
    const query: PartySearchBody = {
      ...(kind ? { kind } : {}),
      ...(status ? { status } : {}),
    };
    const [t, tKind, tStatus, list] = await Promise.all([
      getTranslations('admin.finance.legalParties'),
      getTranslations('legalParties.kinds'),
      getTranslations('legalParties.statuses'),
      fetchMine<adminQueryLegalPartiesResponse>(getAdminQueryLegalPartiesUrl(), {
        search: { ...query, limit: ADMIN_PAGE_SIZE },
      }),
    ]);
    const current = { [KIND_PARAM]: kind, [STATUS_PARAM]: status };
    return (
      <AdminPage
        title={t('title')}
        intro={t('intro')}
        actions={
          <Link className={buttonVariants({ size: 'sm' })} href={ADMIN_PATHS.finance.newLegalParty}>
            {t('newLink')}
          </Link>
        }
      >
        <FilterNav
          label={t('kindFilter')}
          path={ADMIN_PATHS.finance.legalParties}
          name={KIND_PARAM}
          current={kind}
          query={current}
          options={[
            { label: t('allKinds') },
            ...KINDS.map((value) => ({ value, label: tKind(value) })),
          ]}
        />
        <FilterNav
          label={t('statusFilter')}
          path={ADMIN_PATHS.finance.legalParties}
          name={STATUS_PARAM}
          current={status}
          query={current}
          options={[
            { label: t('allStatuses') },
            ...STATUSES.map((value) => ({ value, label: tStatus(value) })),
          ]}
        />
        <PartyListView
          key={JSON.stringify(query)}
          params={query}
          first={mapPage(list, toPartyRow)}
        />
        <PartySearch />
      </AdminPage>
    );
  });
}
