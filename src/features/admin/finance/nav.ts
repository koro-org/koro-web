import { ADMIN_PATHS } from '@/lib/routes';

import type { AdminNavGroup, AdminNavTab } from '../nav';
import { ADMIN_ACTIONS } from '../roles';

/**
 * Finans grubu (WEB-017; 07 §3.4, WEB-095: 8 öğe). Öğe ya da sekme başına roller 03 §5 ipucudur (`ADMIN_ACTIONS`):
 * finans yöneticisi para hareketlerinin hepsini, platform yöneticisi okuma + iade talebi (Q-29) + taraf/hesap işlerini,
 * destek yalnız siparişleri görür. Faz A'da eski rotalar sekmedir (Ödemeler · Havaleler, İadeler · Talepler,
 * Hakedişler · Ödenebilir kalemler, Yasal taraflar · Kuruluşlar). Hesaplar (banka, tahsilat) Ayarlar'da. Yetki Go'da.
 */
const F = ADMIN_PATHS.finance;

export const FINANCE_NAV: AdminNavGroup = {
  key: 'finance',
  items: [
    { key: 'orders', icon: 'cart', href: F.orders, roles: ADMIN_ACTIONS.orderList },
    {
      key: 'payments',
      icon: 'wallet',
      tabs: [
        { key: 'payments', href: F.payments, roles: ADMIN_ACTIONS.paymentList },
        { key: 'transfers', href: F.transfers, roles: ADMIN_ACTIONS.transferList },
      ],
    },
    {
      key: 'refunds',
      icon: 'undo',
      tabs: [
        { key: 'refunds', href: F.refunds, roles: ADMIN_ACTIONS.refundList },
        { key: 'refundRequests', href: F.refundRequests, roles: ADMIN_ACTIONS.refundRequestList },
      ],
    },
    {
      key: 'payouts',
      icon: 'handCoins',
      tabs: [
        { key: 'payouts', href: F.payouts, roles: ADMIN_ACTIONS.payoutList },
        { key: 'payables', href: F.payables, roles: ADMIN_ACTIONS.payoutManage },
      ],
    },
    {
      key: 'receivables',
      icon: 'banknote',
      href: F.receivables,
      roles: ADMIN_ACTIONS.receivableList,
    },
    { key: 'invoices', icon: 'receipt', href: F.invoices, roles: ADMIN_ACTIONS.invoiceList },
    { key: 'ledger', icon: 'bookOpen', href: F.ledger, roles: ADMIN_ACTIONS.ledgerList },
    {
      key: 'parties',
      icon: 'landmark',
      tabs: [
        { key: 'legalParties', href: F.legalParties, roles: ADMIN_ACTIONS.legalPartyManage },
        { key: 'financeOrgs', href: F.orgs, roles: ADMIN_ACTIONS.payeeManage },
      ],
    },
  ],
};

/** Ayarlar'daki finans hesapları: alacaklı banka hesapları kuyruğu ve Koro tahsilat hesapları. */
export const FINANCE_SETTINGS_TABS: readonly AdminNavTab[] = [
  { key: 'bankAccounts', href: F.bankAccounts, roles: ADMIN_ACTIONS.bankAccountList },
  {
    key: 'collectionAccounts',
    href: F.collectionAccounts,
    roles: ADMIN_ACTIONS.collectionAccountList,
  },
];
