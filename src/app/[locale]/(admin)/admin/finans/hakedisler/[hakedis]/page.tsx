import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkList } from '@/components/ui/link-row';
import { AdminPage } from '@/features/admin/components/admin-page';
import { ActorRef } from '@/features/admin/components/actor-ref';
import { DateTime } from '@/features/admin/components/date-time';
import { IbanReveal } from '@/features/admin/finance/components/iban-reveal';
import { PAYOUT_PARAM, RECORD_PARAM } from '@/features/admin/finance/model';
import { PayoutSteps } from '@/features/admin/finance/payouts/components/payout-steps';
import { ReplacePayoutReceipt } from '@/features/admin/finance/payouts/components/replace-receipt';
import { toPayoutAdminView } from '@/features/admin/finance/view';
import { adminTitle } from '@/features/admin/metadata';
import { canHint } from '@/features/admin/roles';
import { type AdminRouteParams, openAdminPage } from '@/features/admin/server/context';
import { guardAdminPage } from '@/features/admin/server/guard';
import { fetchMine } from '@/features/me/server/fetch';
import { PayoutDetails } from '@/features/payouts/components/payout-details';
import { Link } from '@/i18n/navigation';
import {
  type adminGetPayoutResponse,
  getAdminGetPayoutUrl,
} from '@/lib/api/generated/endpoints/ledger/ledger';
import { isUuid } from '@/lib/ids';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

export const generateMetadata = adminTitle('payout');

const F = ADMIN_PATHS.finance;

/**
 * Hakediş ödemesi (WEB-017; `adminGetPayout`): Go'nun tutarı, dondurulan hesap (yalnız Go'nun maskeli değeri, BE-129;
 * kullanımdan kalkan dekont adresi hiç okunmaz: `toPayoutAdminView`), dört göz adımlarını atanlar, ödenen kalemler,
 * dekont (ödendiyse; `PayoutDetails` → yalnız tıklanınca denetimli `downloadOrgPayoutReceipt`, fin/pad'e açık; ayrı
 * yönetim ucu yok; reddedilmiş dekontta rozet + finansa "dekontu yeniden yükle", BE-154) ve finans yöneticisinin
 * adımları (`PayoutSteps`). EFT'yi bankada yazacak yönetici dondurulan
 * hesabın tam IBAN'ını gerekçeyle görür (`IbanReveal`, Q-27; her gösterme denetimde).
 */
export default async function Page({ params }: AdminRouteParams<{ hakedis: string }>) {
  const ctx = await openAdminPage(params);
  const { hakedis } = await params;
  if (!isUuid(hakedis)) notFound();
  return guardAdminPage(async () => {
    const [t, dto] = await Promise.all([
      getTranslations('admin.finance.payouts'),
      fetchMine<adminGetPayoutResponse>(getAdminGetPayoutUrl(hakedis)),
    ]);
    const p = toPayoutAdminView(dto);
    return (
      <AdminPage
        title={t('detailTitle', { amount: formatMoney(p.amount, p.currency) })}
        back={{ href: F.payouts, label: t('back') }}
      >
        <PayoutDetails
          orgId={p.org_id}
          payout={p}
          saleHref={(orderId) => F.order(orderId)}
          receiptReplace={
            canHint(ctx.roles, 'payoutManage') ? (
              <ReplacePayoutReceipt payoutId={p.payout_id} />
            ) : undefined
          }
        />
        <IbanReveal target={{ kind: 'payout', id: p.payout_id }} roles={ctx.roles} />
        <SectionCard aria-labelledby="payout-eyes-title">
          <h2 id="payout-eyes-title">{t('eyesTitle')}</h2>
          <DescriptionList>
            <dt>{t('createdBy')}</dt>
            <dd>
              <ActorRef userId={p.created_by} me={ctx.userId} /> · <DateTime iso={p.created_at} />
            </dd>
            {p.approved_by && p.approved_at ? (
              <>
                <dt>{t('approvedBy')}</dt>
                <dd>
                  <ActorRef userId={p.approved_by} me={ctx.userId} /> ·{' '}
                  <DateTime iso={p.approved_at} />
                </dd>
              </>
            ) : null}
            {p.paid_by ? (
              <>
                <dt>{t('paidBy')}</dt>
                <dd>
                  <ActorRef userId={p.paid_by} me={ctx.userId} />
                  {p.paid_at ? (
                    <>
                      {' · '}
                      <DateTime iso={p.paid_at} />
                    </>
                  ) : null}
                </dd>
              </>
            ) : null}
          </DescriptionList>
        </SectionCard>
        <LinkList>
          <li>
            <Link href={F.payee(p.org_id, p.payee_id)}>{t('payeeLink')}</Link>
          </li>
          <li>
            <Link href={{ pathname: F.invoices, query: { [PAYOUT_PARAM]: p.payout_id } }}>
              {t('invoicesLink')}
            </Link>
          </li>
          <li>
            <Link href={{ pathname: F.ledger, query: { [RECORD_PARAM]: p.payout_id } }}>
              {t('ledgerLink')}
            </Link>
          </li>
        </LinkList>
        <PayoutSteps payout={p} me={ctx.userId} roles={ctx.roles} reauth={ctx.reauth} />
      </AdminPage>
    );
  });
}
