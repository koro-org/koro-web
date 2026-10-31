import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import { Notice } from '@/components/ui/notice';
import { ClubClaimForm } from '@/features/club-claims/components/club-claim-form';
import { latestClaimFor } from '@/features/club-claims/model';
import { loadClub } from '@/features/clubs/data';
import { EventTime } from '@/features/events/components/event-time';
import { appTitle } from '@/features/me/metadata';
import { fetchMine } from '@/features/me/server/fetch';
import { clubPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { initLocale } from '@/i18n/server';
import {
  getListMyClubClaimsUrl,
  type listMyClubClaimsResponse,
} from '@/lib/api/generated/endpoints/directory/directory';
import { isUuid } from '@/lib/ids';
import { CLUB_CLAIMS_PATH, EDU_VERIFICATION_PATH } from '@/lib/routes';

type Props = { params: Promise<{ locale: string; kulup: string }> };

export const generateMetadata = appTitle('clubClaimNew');

/** Taleplerin en yenisinden bu kadarı taranır (Go yeni → eski sıralar; bekleyen talebi yine Go 409 ile korur). */
const CLAIM_SCAN = 100;

/**
 * Kulüp sahiplenme başvurusu (WEB-034; `createClubClaim`). Kulüp yolda değişmez org kimliğiyle; adı ve üniversitesi
 * public okumadan (`loadClub`, kişisel veri yok). Okurun bu kulübe son talebi `listMyClubClaims`'ten (önbelleksiz):
 * bekleyen talep varken form gösterilmez (Go'da da 409 `directory.claim_pending`). Sahiplenilmiş kulüp de başvuru alır
 * (kulübün birden çok yöneticisi olabilir).
 */
export default async function Page({ params }: Props) {
  await initLocale(params);
  const { kulup } = await params;
  if (!isUuid(kulup)) notFound();
  const [club, claims, t, tStatus] = await Promise.all([
    loadClub(kulup),
    fetchMine<listMyClubClaimsResponse>(getListMyClubClaimsUrl({ limit: CLAIM_SCAN })),
    getTranslations('clubClaims'),
    getTranslations('follows.claimStatuses'),
  ]);
  if (!club) notFound();
  const latest = latestClaimFor(claims.items, club.org.orgId);
  return (
    <main id="main">
      <h1>{t('newTitle', { name: club.org.name })}</h1>
      <p>{club.university.name}</p>
      <p>{t('intro')}</p>
      <p>
        {t('eligibility')} <Link href={EDU_VERIFICATION_PATH}>{t('verifyLink')}</Link>
      </p>
      {latest ? (
        <SectionCard aria-labelledby="club-claim-latest">
          <h2 id="club-claim-latest">{t('latestTitle')}</h2>
          <DescriptionList>
            <dt>{t('status')}</dt>
            <dd>{tStatus(latest.status)}</dd>
            <dt>{t('createdAt')}</dt>
            <dd>
              <EventTime value={latest.created_at} />
            </dd>
          </DescriptionList>
          <p>
            <Link href={CLUB_CLAIMS_PATH}>{t('claimsLink')}</Link>
          </p>
        </SectionCard>
      ) : null}
      {latest?.status === 'pending' ? (
        <Notice role="status" variant="warning" className="mb-4">
          {t('pendingNotice')}
        </Notice>
      ) : (
        <ClubClaimForm clubId={club.org.orgId} />
      )}
      <p>
        <Link href={clubPath(club.org.slug)}>{t('backToClub', { name: club.org.name })}</Link>
      </p>
    </main>
  );
}
