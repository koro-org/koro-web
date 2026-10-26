import 'server-only';

import { notFound } from 'next/navigation';

import { fetchMine, fetchMineVersioned } from '@/features/me/server/fetch';
import {
  getGetPayeeBalanceUrl,
  type getPayeeBalanceResponse,
} from '@/lib/api/generated/endpoints/ledger/ledger';
import {
  getGetOrgPayeeUrl,
  getListOrgPayeesUrl,
  getListPayeeBankAccountsUrl,
  type getOrgPayeeResponse,
  type listOrgPayeesResponse,
  type listPayeeBankAccountsResponse,
} from '@/lib/api/generated/endpoints/parties/parties';
import { isUuid } from '@/lib/ids';

import {
  type BalanceView,
  type BankAccountRow,
  type PayeeView,
  toBankAccountRow,
  toPayeeView,
} from '../view';

/**
 * Alacaklı okumaları (WEB-012): oturumla, önbelleksiz (`fetchMine` → `serverFetch` no-store). Bakiye her alacaklı için
 * Go'nun defterinden ayrı okunur (kulübün alacaklısı genelde bir-iki tanedir). Çıktı görünüm modelidir: tam IBAN yok.
 */
export type PayeeWithBalance = { payee: PayeeView; balance: BalanceView };

async function balanceOf(orgId: string, payeeId: string): Promise<BalanceView> {
  const b = await fetchMine<getPayeeBalanceResponse>(getGetPayeeBalanceUrl(orgId, payeeId));
  return {
    currency: b.currency,
    payable_amount: b.payable_amount,
    pending_payout_amount: b.pending_payout_amount,
    paid_out_amount: b.paid_out_amount,
    receivable_amount: b.receivable_amount,
  };
}

export async function loadPayees(orgId: string): Promise<PayeeWithBalance[]> {
  const list = await fetchMine<listOrgPayeesResponse>(getListOrgPayeesUrl(orgId));
  return Promise.all(
    list.items.map(async (dto) => ({
      payee: toPayeeView(dto),
      balance: await balanceOf(orgId, dto.payee_id),
    })),
  );
}

/**
 * Tek alacaklı + bakiye + banka hesapları; biçim dışı/görünmeyen/başka org'un alacaklısı 404. `etag` alacaklının
 * sürümü ve `protocolRef` üniversite protokolü yalnız finans yönetiminin güncelleme formu içindir (WEB-017; org
 * görünüm modeline girmez).
 */
export async function loadPayee(
  orgId: string,
  payeeId: string,
): Promise<PayeeWithBalance & { accounts: BankAccountRow[]; etag?: string; protocolRef?: string }> {
  if (!isUuid(payeeId)) notFound();
  const read = await fetchMineVersioned<getOrgPayeeResponse>(getGetOrgPayeeUrl(orgId, payeeId), {
    missing: [404],
  });
  const dto = read?.data;
  if (!read || !dto || dto.org_id !== orgId) notFound();
  const [balance, accounts] = await Promise.all([
    balanceOf(orgId, payeeId),
    fetchMine<listPayeeBankAccountsResponse>(getListPayeeBankAccountsUrl(orgId, payeeId)),
  ]);
  return {
    payee: toPayeeView(dto),
    balance,
    accounts: accounts.items.map(toBankAccountRow),
    etag: read.etag,
    protocolRef: dto.university_protocol_ref,
  };
}
