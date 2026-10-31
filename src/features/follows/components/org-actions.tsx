import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { actionBarClassName } from '@/components/ui/action-bar';
import { SignInAction } from '@/features/public/components/sign-in-action';
import { hasSessionCookie } from '@/lib/api/server';

import { NO_RELATION } from '../relations';
import { myOrgRelations } from '../server/relations';
import { OrgActionButtons } from './org-action-buttons';

/**
 * Public org sayfasının ve kartının eylem yeri (WEB-005). Sayfa gövdesi önbellekli ve anonimdir; bu bileşen önbelleğin
 * dışındaki `<Suspense>` deliğidir: oturum cookie'si yoksa giriş bağlantıları (dönüşte bu sayfa), varsa okurun
 * durumuyla (`listMyOrgRelations`, BE-122) başlayan istemci düğmeleri. Eylemler tarayıcıdan aynı origin'e.
 *
 * `pageOrgIds` (liste kartı): sayfadaki bütün org'lar; her delik aynı listeyi verir, durum sayfa başına tek toplu
 * çağrıyla okunur (`myOrgRelations`). Kartta yalnız takip düğmesi; katıl/sessize al ve kuruluşu şikâyet et (WEB-035)
 * org sayfasında. Go oturumu geçersiz sayarsa (401) giriş bağlantısı.
 */
export async function OrgActions({
  orgId,
  joinable,
  returnPath,
  pageOrgIds,
}: {
  orgId: string;
  /** Kulüp sayfası: "Kulübe katıl" da gösterilir. */
  joinable: boolean;
  returnPath: string;
  pageOrgIds?: readonly string[];
}) {
  const card = pageOrgIds !== undefined;
  const t = await getTranslations('follows.actions');
  const report = await getTranslations('feed.report');
  const signIn = (
    <ul className={actionBarClassName}>
      {joinable && !card ? (
        <li>
          <SignInAction returnPath={returnPath}>{t('join')}</SignInAction>
        </li>
      ) : null}
      <li>
        <SignInAction returnPath={returnPath}>{t('follow')}</SignInAction>
      </li>
      {card ? null : (
        <li>
          <SignInAction returnPath={returnPath}>{report('openOrg')}</SignInAction>
        </li>
      )}
    </ul>
  );
  return (
    <Suspense fallback={signIn}>
      <ViewerActions
        orgId={orgId}
        joinable={joinable && !card}
        card={card}
        batch={pageOrgIds ?? [orgId]}
        signIn={signIn}
      />
    </Suspense>
  );
}

async function ViewerActions({
  orgId,
  joinable,
  card,
  batch,
  signIn,
}: {
  orgId: string;
  joinable: boolean;
  card: boolean;
  batch: readonly string[];
  signIn: ReactNode;
}) {
  if (!(await hasSessionCookie())) return signIn;
  const relations = await myOrgRelations(batch.includes(orgId) ? batch : [...batch, orgId]);
  if (!relations) return signIn;
  return (
    <OrgActionButtons
      orgId={orgId}
      joinable={joinable}
      followOnly={card}
      initial={relations.get(orgId) ?? NO_RELATION}
    />
  );
}
