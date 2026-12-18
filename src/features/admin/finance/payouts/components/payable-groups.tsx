'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ChoiceGroup } from '@/components/forms/fields';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link, useRouter } from '@/i18n/navigation';
import { adminCreatePayout } from '@/lib/api/generated/endpoints/ledger/ledger';
import type { PayableGroupDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { formatMoney } from '@/lib/money';
import { ADMIN_PATHS } from '@/lib/routes';

import { DateTime } from '../../../components/date-time';
import { StepAction } from '../../components/step-action';

/**
 * Hakedişe hazır kalemler (`adminListPayables`; 03 §5.17 `ledger.payable.list` yalnız fin; WEB-017): alacaklı başına
 * ödenmiş, teslim edilmiş, bekleme süresi dolmuş, iadeler sonrası satıcı payı pozitif, henüz ödenmemiş ve hiçbir
 * hakedişte olmayan kalemler. Toplam ve kalem tutarları Go'nun; seçilen kalemlerin toplamı istemcide hesaplanmaz
 * (Go hakedişi oluştururken tutarı kendisi bulur ve yanıtta döner). Kalem seçilmezse alacaklının bütün ödenebilir
 * kalemleri alınır. Hakediş onay bekler (başka bir fin; dört göz); oluşturunca ayrıntı sayfasına gidilir.
 */
const F = ADMIN_PATHS.finance;

const toArray = (value: unknown) =>
  Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];

const schema = z.object({ order_line_ids: z.preprocess(toArray, z.array(z.uuid())) });

export function PayableGroups({ groups }: { groups: readonly PayableGroupDTO[] }) {
  const t = useTranslations('admin.finance.payables');
  const router = useRouter();
  if (groups.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <ul>
      {groups.map((g) => (
        <li key={g.payee_id}>
          <article aria-labelledby={`payable-${g.payee_id}`}>
            <h2 id={`payable-${g.payee_id}`}>
              <Link href={F.payee(g.org_id, g.payee_id)}>{t('payee')}</Link> ·{' '}
              {t('total', { amount: formatMoney(g.total_amount, g.currency) })}
            </h2>
            <CardList>
              {g.lines.map((line) => (
                <CardListItem key={line.line_id}>
                  <p>
                    <Link href={F.order(line.order_id)}>
                      {t('order', { orderNo: line.order_no })}
                    </Link>
                    {' · '}
                    {formatMoney(line.amount, g.currency)}
                    {' · '}
                    {t('fulfilledAt')} <DateTime iso={line.fulfilled_at} />
                  </p>
                </CardListItem>
              ))}
            </CardList>
            <StepAction
              id={`payable-${g.payee_id}-create`}
              label={t('create')}
              intro={t('createIntro')}
              schema={schema}
              defaults={{ order_line_ids: [] }}
              labels={{ order_line_ids: t('lines') }}
              run={async ({ order_line_ids }, keyFor) => {
                const body = {
                  payee_id: g.payee_id,
                  ...(order_line_ids.length > 0 ? { order_line_ids } : {}),
                };
                return okData(await adminCreatePayout(body, { headers: keyFor(body) }));
              }}
              onDone={(payout) => router.push(F.payout(payout.payout_id))}
            >
              <ChoiceGroup
                name="order_line_ids"
                hint={t('linesHint')}
                options={g.lines.map((line) => ({
                  value: line.line_id,
                  label: t('lineOption', {
                    orderNo: line.order_no,
                    amount: formatMoney(line.amount, g.currency),
                  }),
                }))}
              />
            </StepAction>
          </article>
        </li>
      ))}
    </ul>
  );
}
