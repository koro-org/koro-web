'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { LoadMore } from '@/components/load-more';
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
 */
const NOTE = AdminDecideClubClaimBody.shape.decision_note;

export function ClubClaimList({
  status,
  first,
}: {
  status?: AdminListClubClaimsStatus;
  first: AdminClubClaimList;
}) {
  const t = useTranslations('university.claims');
  const router = useRouter();
  const [decided, setDecided] = useState<{ club: string; status: string }>();
  const pages = useCursorPages<AdminClubClaimDTO>(first, (cursor) =>
    adminListClubClaims({ ...(status ? { status } : {}), limit: ORG_PAGE_SIZE, cursor }),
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
      {pages.items.length === 0 ? <p>{t('empty')}</p> : null}
      <ul>
        {pages.items.map((claim) => (
          <li key={claim.claim_id}>
            <ClubClaim
              claim={claim}
              onDecided={(result) => {
                setDecided({ club: result.club.name, status: result.status });
                router.refresh();
              }}
            />
          </li>
        ))}
      </ul>
      <LoadMore pages={pages} />
    </>
  );
}

function ClubClaim({
  claim: c,
  onDecided,
}: {
  claim: AdminClubClaimDTO;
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
  return (
    <article aria-labelledby={titleId}>
      <h2 id={titleId}>{c.club.name}</h2>
      <dl>
        <dt>{t('claimant')}</dt>
        <dd>{claimant || t('unknownClaimant')}</dd>
        <dt>{t('roleInClub')}</dt>
        <dd>{c.role_in_club}</dd>
        <dt>{t('status')}</dt>
        <dd>{t(`statuses.${c.status}`)}</dd>
        <dt>{t('createdAt')}</dt>
        <dd>{date(c.created_at)}</dd>
        <dt>{t('clubState')}</dt>
        <dd>{t(`clubStates.${c.club.claim_status}`)}</dd>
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
      </dl>
      {c.evidence_text ? (
        <>
          <h3>{t('evidenceText')}</h3>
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
      {c.status === 'pending' ? (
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
