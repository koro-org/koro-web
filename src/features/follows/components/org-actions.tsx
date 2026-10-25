import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { SignInAction } from '@/features/public/components/sign-in-action';
import { hasSessionCookie } from '@/lib/api/server';

import { OrgActionButtons } from './org-action-buttons';

/**
 * Public org sayfasının eylem yeri (WEB-005). Sayfa gövdesi önbellekli ve anonimdir; bu bileşen önbelleğin dışındaki
 * `<Suspense>` deliğidir: oturum cookie'si yoksa giriş bağlantıları (dönüşte bu sayfa), varsa istemci düğmeleri.
 * Go'ya sunucudan istek gitmez; eylemler tarayıcıdan aynı origin'e.
 */
export async function OrgActions({
  orgId,
  joinable,
  returnPath,
}: {
  orgId: string;
  /** Kulüp sayfası: "Kulübe katıl" da gösterilir. */
  joinable: boolean;
  returnPath: string;
}) {
  const t = await getTranslations('follows.actions');
  const signIn = (
    <ul>
      {joinable ? (
        <li>
          <SignInAction returnPath={returnPath}>{t('join')}</SignInAction>
        </li>
      ) : null}
      <li>
        <SignInAction returnPath={returnPath}>{t('follow')}</SignInAction>
      </li>
    </ul>
  );
  return (
    <Suspense fallback={signIn}>
      <ViewerActions orgId={orgId} joinable={joinable} signIn={signIn} />
    </Suspense>
  );
}

async function ViewerActions({
  orgId,
  joinable,
  signIn,
}: {
  orgId: string;
  joinable: boolean;
  signIn: ReactNode;
}) {
  if (!(await hasSessionCookie())) return signIn;
  return <OrgActionButtons orgId={orgId} joinable={joinable} />;
}
