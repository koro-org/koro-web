import { STATUS_PARAM } from '@/features/org/list';
import { AdminListRefundsStatus, QueryTransfersInputBodyStatus } from '@/lib/api/generated/model';
import { ADMIN_PATHS } from '@/lib/routes';

import { canHint } from '../roles';

const F = ADMIN_PATHS.finance;
const TASKS = [
  {
    key: 'transfers',
    action: 'transferManage',
    href: `${F.transfers}?${STATUS_PARAM}=${QueryTransfersInputBodyStatus.unmatched}`,
  },
  {
    key: 'refunds',
    action: 'refundManage',
    href: `${F.refunds}?${STATUS_PARAM}=${AdminListRefundsStatus.requested}`,
  },
  { key: 'payables', action: 'payoutManage', href: F.payables },
] as const;

/** Finans iş listeleri için sayaç yok. Yalnız işlem yapabilen rollere bağlantı ipucu verilir. */
export function financeTasks(roles: readonly string[]) {
  return TASKS.filter(({ action }) => canHint(roles, action));
}
