'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { LoadMore } from '@/components/load-more';
import { CardList, CardListItem, cardSubheadingClassName } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { descriptionToText } from '@/features/events-manage/description';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { useRouter } from '@/i18n/navigation';
import {
  decideUniversityOfferingApproval,
  listUniversityOfferingApprovals,
} from '@/lib/api/generated/endpoints/catalog/catalog';
import type { OfferingDTO, OfferingListOutputBody } from '@/lib/api/generated/model';
import { DecideUniversityOfferingApprovalBody } from '@/lib/api/generated/zod/catalog/catalog.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { formatMoney, formatRateBp } from '@/lib/money';

import { type DecisionOutcome, decisionOutcome, platformApproved } from '../offering';
import { DecisionForm } from './decision-form';

/**
 * Üniversite onayı bekleyen kulüp teklifleri (WEB-014; `listUniversityOfferingApprovals`, en eskisi önce). Go yalnız
 * bu üniversitenin kulüplerinin, üniversite onayı isteyen ve onay bekleyen tekliflerini döndürür (03 §5.14 U·k-cs:
 * yalnız `university_rep`). İlk sayfa sunucuda, devamı istemcide ham istekle. Karar (`decideUniversityOfferingApproval`):
 * onay, platform da onayladıysa teklifi satışa çıkarır, onaylamadıysa platform incelemesi sürer; ret teklifi taslağa
 * döndürür (platform onayı düşer). Not satıcıya gösterilir. Dört göz bu uçta yok (tek temsilci kararı; platform onayı
 * ayrı kapı). Başarıda liste sunucuda yeniden okunur.
 */
const NOTE = DecideUniversityOfferingApprovalBody.shape.note;

export function OfferingApprovalList({
  orgId,
  first,
}: {
  orgId: string;
  first: OfferingListOutputBody;
}) {
  const t = useTranslations('university.approvals');
  const router = useRouter();
  const [outcome, setOutcome] = useState<{ title: string; outcome: DecisionOutcome }>();
  const pages = useCursorPages<OfferingDTO>(first, (cursor) =>
    listUniversityOfferingApprovals(orgId, { limit: ORG_PAGE_SIZE, cursor }),
  );
  return (
    <>
      <p role="status">
        {outcome ? t(`outcomes.${outcome.outcome}`, { title: outcome.title }) : null}
      </p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((offering) => (
          <CardListItem key={offering.offering_id}>
            <OfferingApproval
              orgId={orgId}
              offering={offering}
              onDecided={(decided) => {
                setOutcome({ title: offering.title, outcome: decisionOutcome(decided) });
                router.refresh();
              }}
            />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function OfferingApproval({
  orgId,
  offering: o,
  onDecided,
}: {
  orgId: string;
  offering: OfferingDTO;
  onDecided: (decided: OfferingDTO) => void;
}) {
  const t = useTranslations('university.approvals');
  const format = useFormatter();
  const titleId = `offering-${o.offering_id}`;
  const date = (value: string) => (
    <time dateTime={value}>
      {format.dateTime(new Date(value), { dateStyle: 'medium', timeStyle: 'short' })}
    </time>
  );
  const description = o.description_json ? descriptionToText(o.description_json).text : '';
  const total = o.approval?.quantity_total;
  return (
    <article aria-labelledby={titleId}>
      <h2 id={titleId}>{o.title}</h2>
      <DescriptionList>
        <dt>{t('seller')}</dt>
        <dd>{o.seller.name}</dd>
        <dt>{t('service')}</dt>
        <dd>{o.service.name}</dd>
        {o.event ? (
          <>
            <dt>{t('event')}</dt>
            <dd>
              {o.event.title} · {date(o.event.starts_at)}
            </dd>
          </>
        ) : null}
        <dt>{t('unitPrice')}</dt>
        <dd>
          {t('priceWithVat', {
            price: formatMoney(o.unit_price_amount, o.currency),
            vat: formatRateBp(o.vat_rate_bp),
          })}
        </dd>
        <dt>{t('quantity')}</dt>
        <dd>
          {total === null || total === undefined ? t('unlimited') : format.number(total)}
          {o.per_buyer_limit ? ` · ${t('perBuyer', { count: o.per_buyer_limit })}` : null}
        </dd>
        {o.sales_start_at && o.sales_end_at ? (
          <>
            <dt>{t('salesWindow')}</dt>
            <dd>
              {date(o.sales_start_at)} – {date(o.sales_end_at)}
            </dd>
          </>
        ) : null}
        {o.fulfil_by ? (
          <>
            <dt>{t('fulfilBy')}</dt>
            <dd>{date(o.fulfil_by)}</dd>
          </>
        ) : null}
        {o.approval?.submitted_at ? (
          <>
            <dt>{t('submittedAt')}</dt>
            <dd>{date(o.approval.submitted_at)}</dd>
          </>
        ) : null}
        <dt>{t('platformReview')}</dt>
        <dd>{platformApproved(o) ? t('platformApproved') : t('platformPending')}</dd>
      </DescriptionList>
      {description ? <p>{description}</p> : null}
      {o.deliverables.length > 0 ? (
        <>
          <h3 className={cardSubheadingClassName}>{t('deliverables')}</h3>
          <CardList>
            {o.deliverables.map((d) => (
              <CardListItem key={d.key}>{d.label}</CardListItem>
            ))}
          </CardList>
        </>
      ) : null}
      <DecisionForm
        id={`decide-${o.offering_id}`}
        legend={t('decision')}
        noteField="note"
        note={NOTE}
        noteLabel={t('note')}
        noteHint={t('noteHint')}
        submitLabel={t('submit')}
        run={async (body, headers) =>
          okData(await decideUniversityOfferingApproval(orgId, o.offering_id, body, { headers }))
        }
        onDone={onDecided}
      />
    </article>
  );
}
