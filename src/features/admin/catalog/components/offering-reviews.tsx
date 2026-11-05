'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { OfferingDetails } from '@/features/offerings/components/offering-details';
import { DecisionForm } from '@/features/university/components/decision-form';
import { Link, useRouter } from '@/i18n/navigation';
import {
  adminDecideOffering,
  adminListOfferingReviewQueue,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import type { OfferingDTO, OfferingListOutputBody } from '@/lib/api/generated/model';
import { AdminDecideOfferingBody } from '@/lib/api/generated/zod/catalog/catalog.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { ADMIN_PATHS } from '@/lib/routes';

import { isOwnOffering } from '../../four-eyes';
import { ADMIN_PAGE_SIZE } from '../../list';

/**
 * Platform onayı bekleyen teklifler (`adminListOfferingReviewQueue`, en eski gönderim önce; 03 §5.14
 * `catalog.offering.decide`, pad · k24). **Dört göz:** teklifi oluşturan kişi karar veremez (Go 403
 * `authz.four_eyes_violation`): oluşturan `approval.created_by`'da (BE-128), kendi teklifinde karar formu yerine not. Onay
 * alacaklı, banka hesabı ve ticaret politikası yeniden denetlendikten sonra teklifi satışa çıkarır; üniversite onayı
 * da gerekiyorsa o beklenir. Ret gerekçe ister (satıcıya gösterilir, kişisel veri yazılmaz) ve teklifi taslağa
 * döndürür. Ayrıntı ve karar formu ortak parçalar (`OfferingDetails`, `DecisionForm`); tutarlar Go'nun alanı.
 */
const NOTE = AdminDecideOfferingBody.shape.rejection_reason;

export function OfferingReviewList({ first, me }: { first: OfferingListOutputBody; me: string }) {
  const t = useTranslations('admin.offerings');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  const pages = useCursorPages<OfferingDTO>(first, (cursor) =>
    adminListOfferingReviewQueue({ limit: ADMIN_PAGE_SIZE, cursor }),
  );
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((o) => (
          <CardListItem key={o.offering_id}>
            <article aria-labelledby={`offering-${o.offering_id}`}>
              <h2 id={`offering-${o.offering_id}`}>{o.title}</h2>
              <p>
                {t('seller')} <Link href={ADMIN_PATHS.org(o.seller.org_id)}>{o.seller.name}</Link>
              </p>
              <OfferingDetails offering={o} titleId={`offering-${o.offering_id}`} />
              {isOwnOffering(o, me) ? (
                <p>{t('ownOffering')}</p>
              ) : (
                <DecisionForm
                  id={`admin-decide-${o.offering_id}`}
                  legend={t('decision')}
                  noteField="rejection_reason"
                  note={NOTE}
                  noteLabel={t('rejectionReason')}
                  noteHint={t('rejectionReasonHint')}
                  submitLabel={t('submit')}
                  run={async (body, headers) =>
                    okData(await adminDecideOffering(o.offering_id, body, { headers }))
                  }
                  onDone={(decided) => {
                    setNotice(
                      t(
                        decided.status === 'active'
                          ? 'onSale'
                          : decided.status === 'draft'
                            ? 'rejected'
                            : 'awaitingUniversity',
                        { title: o.title },
                      ),
                    );
                    router.refresh();
                  }}
                />
              )}
            </article>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
