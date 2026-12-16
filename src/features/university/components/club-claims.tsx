'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { LoadMore } from '@/components/load-more';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem, cardSubheadingClassName } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { useRouter } from '@/i18n/navigation';
import {
  adminDecideClubClaim,
  adminGetClubClaim,
  adminListClubClaims,
} from '@/lib/api/generated/endpoints/directory/directory';
import type {
  AdminClubClaimDTO,
  AdminClubClaimDTOEvidenceState,
  AdminClubClaimList,
  AdminListClubClaimsStatus,
} from '@/lib/api/generated/model';
import { AdminDecideClubClaimBody } from '@/lib/api/generated/zod/directory/directory.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';

import { DecisionForm } from './decision-form';

/**
 * Kulüp sahiplik talepleri (WEB-014; `adminListClubClaims`, E-21 / 03 k33). Go temsilciye yalnız **karar vereceği**
 * talepleri döndürür: temsil ettiği üniversitelerin hassas olmayan kulüpleri, 7 günden yeni (sonra platforma devredilir);
 * başkaları 404. Liste kişisel veri taşır (başvuranın adı, kulüpteki rolü, açıklaması) ve her okuma Go'da denetlenir:
 * sunucuda önbelleksiz, devamı istemcide ham istekle. Kanıt dosyası yalnız tıklanınca `adminGetClubClaim` ile alınan
 * ≤ 5 dk'lık imzalı adresle açılır (`openSignedDownload`, `NO_STORE`; virüs taraması geçmemişse açılmaz). Onay başvuranı
 * kulüp yöneticisi yapar (aynı işlemde); not başvurana gösterilmez. Kendi talebine kimse karar veremez (Go 403).
 *
 * Yönetim paneli de aynı listeyi kullanır (WEB-015; `platform`): destek ve platform yöneticisi bütün talepleri görür,
 * her talepte onaylayıcı (`approver`; Go listede yalnız platform personeline verir, BE-184) yazılır; temsilcinin karar
 * vereceği talepte platform yöneticisine form gösterilmez (Go 403), kararı yalnız platform yöneticisi verir (ipucu
 * `canDecide`).
 */
export type ClaimViewer = { platform: true; canDecide: boolean };
const NOTE = AdminDecideClubClaimBody.shape.decision_note;

export function ClubClaimList({
  status,
  universityOrgId,
  first,
  viewer,
}: {
  status?: AdminListClubClaimsStatus;
  /** Üniversite panelinin kuyruğu: yalnız bu üniversitenin kulüpleri (`university_org_id`, BE-127). */
  universityOrgId?: string;
  first: AdminClubClaimList;
  /** Yönetim paneli görünümü (yoksa üniversite temsilcisi). */
  viewer?: ClaimViewer;
}) {
  const t = useTranslations('university.claims');
  const router = useRouter();
  const [decided, setDecided] = useState<{ club: string; status: string }>();
  const pages = useCursorPages<AdminClubClaimDTO>(first, (cursor) =>
    adminListClubClaims({
      ...(status ? { status } : {}),
      ...(universityOrgId ? { university_org_id: universityOrgId } : {}),
      limit: ORG_PAGE_SIZE,
      cursor,
    }),
  );
  return (
    <>
      <p role="status">
        {decided
          ? t(decided.status === 'approved' ? 'approvedNotice' : 'rejectedNotice', {
              club: decided.club,
            })
          : null}
      </p>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((claim) => (
          <CardListItem key={claim.claim_id}>
            <ClubClaim
              claim={claim}
              viewer={viewer}
              onDecided={(result) => {
                setDecided({ club: result.club.name, status: result.status });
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

function ClubClaim({
  claim: c,
  viewer,
  onDecided,
}: {
  claim: AdminClubClaimDTO;
  viewer?: ClaimViewer;
  onDecided: (result: AdminClubClaimDTO) => void;
}) {
  const t = useTranslations('university.claims');
  const format = useFormatter();
  const [evidence, setEvidence] = useState<AdminClubClaimDTOEvidenceState>();
  const titleId = `claim-${c.claim_id}`;
  const date = (value: string) => (
    <time dateTime={value}>{format.dateTime(new Date(value), { dateStyle: 'medium' })}</time>
  );
  const claimant = [c.claimant.first_name, c.claimant.last_name].filter(Boolean).join(' ');
  const decidedByRep = viewer?.platform && c.approver === 'university_rep';
  const canDecide = viewer ? viewer.canDecide && !decidedByRep : true;
  return (
    <article aria-labelledby={titleId}>
      <h2 id={titleId}>{c.club.name}</h2>
      <DescriptionList>
        <dt>{t('claimant')}</dt>
        <dd>{claimant || t('unknownClaimant')}</dd>
        <dt>{t('roleInClub')}</dt>
        <dd>{c.role_in_club}</dd>
        <dt>{t('status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(c.status)}>{t(`statuses.${c.status}`)}</Badge>
        </dd>
        <dt>{t('createdAt')}</dt>
        <dd>{date(c.created_at)}</dd>
        <dt>{t('clubState')}</dt>
        <dd>{t(`clubStates.${c.club.claim_status}`)}</dd>
        {viewer?.platform && c.approver ? (
          <>
            <dt>{t('approver')}</dt>
            <dd>{t(`approvers.${c.approver}`)}</dd>
          </>
        ) : null}
        {c.reviewed_at ? (
          <>
            <dt>{t('reviewedAt')}</dt>
            <dd>{date(c.reviewed_at)}</dd>
          </>
        ) : null}
        {c.decision_note ? (
          <>
            <dt>{t('decisionNote')}</dt>
            <dd>{c.decision_note}</dd>
          </>
        ) : null}
      </DescriptionList>
      {c.evidence_text ? (
        <>
          <h3 className={cardSubheadingClassName}>{t('evidenceText')}</h3>
          <p>{c.evidence_text}</p>
        </>
      ) : null}
      {c.evidence_file_id ? (
        <p>
          <ActionButton
            run={async () => {
              const response = await adminGetClubClaim(c.claim_id, NO_STORE);
              const detail = okData(response);
              if (detail.evidence) {
                await openSignedDownload(async () => ({
                  status: response.status,
                  data: detail.evidence,
                }));
              }
              return detail.evidence_state;
            }}
            onDone={setEvidence}
          >
            {t('downloadEvidence')}
          </ActionButton>
          {evidence && evidence !== 'available' ? (
            <span role="status"> {t(`evidenceStates.${evidence}`)}</span>
          ) : null}
        </p>
      ) : null}
      {c.status === 'pending' && decidedByRep ? <p>{t('decidedByRep')}</p> : null}
      {c.status === 'pending' && canDecide ? (
        <DecisionForm
          id={`decide-claim-${c.claim_id}`}
          legend={t('decision')}
          noteField="decision_note"
          note={NOTE}
          noteLabel={t('note')}
          noteHint={t('noteHint')}
          submitLabel={t('submit')}
          run={async (body, headers) =>
            okData(await adminDecideClubClaim(c.claim_id, body, { headers }))
          }
          onDone={onDecided}
        />
      ) : null}
    </article>
  );
}
