import { ADMIN_PATHS } from '@/lib/routes';

import type { AdminNavGroup } from '../nav';
import { ADMIN_ACTIONS } from '../roles';

/**
 * Finans bölümleri (WEB-017; `ADMIN_NAV`'a eklenir). Öğe başına roller 03 §5 ipucudur (`ADMIN_ACTIONS`); finans
 * yöneticisi para hareketlerinin hepsini, platform yöneticisi okuma + iade talebi (alıcının talebine karar dahil, Q-29) + taraf/hesap işlerini, destek yalnız
 * siparişleri görür. Yetki her uçta Go'da.
 */
const F = ADMIN_PATHS.finance;

export const FINANCE_NAV: readonly AdminNavGroup[] = [
  {
    key: 'financeMoney',
    items: [
      { key: 'transfers', href: F.transfers, roles: ADMIN_ACTIONS.transferList },
      { key: 'payments', href: F.payments, roles: ADMIN_ACTIONS.paymentList },
      { key: 'refunds', href: F.refunds, roles: ADMIN_ACTIONS.refundList },
      { key: 'refundRequests', href: F.refundRequests, roles: ADMIN_ACTIONS.refundRequestList },
      { key: 'receivables', href: F.receivables, roles: ADMIN_ACTIONS.receivableList },
      { key: 'payouts', href: F.payouts, roles: ADMIN_ACTIONS.payoutList },
      { key: 'payables', href: F.payables, roles: ADMIN_ACTIONS.payoutManage },
    ],
  },
  {
    key: 'financeAccounts',
    items: [
      { key: 'bankAccounts', href: F.bankAccounts, roles: ADMIN_ACTIONS.bankAccountList },
      { key: 'financeOrgs', href: F.orgs, roles: ADMIN_ACTIONS.payeeManage },
      { key: 'legalParties', href: F.legalParties, roles: ADMIN_ACTIONS.legalPartyManage },
      {
        key: 'collectionAccounts',
        href: F.collectionAccounts,
        roles: ADMIN_ACTIONS.collectionAccountList,
      },
    ],
  },
  {
    key: 'financeRecords',
    items: [
      { key: 'financeOrders', href: F.orders, roles: ADMIN_ACTIONS.orderList },
      { key: 'invoices', href: F.invoices, roles: ADMIN_ACTIONS.invoiceList },
      { key: 'ledger', href: F.ledger, roles: ADMIN_ACTIONS.ledgerList },
    ],
  },
];
