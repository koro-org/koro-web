import { UserPlusIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { MoreActions } from '@/components/koro/more-actions';
import { actionBarClassName } from '@/components/ui/action-bar';
import { SESSION_PENDING_CLASS, SignInAction } from '@/features/public/components/sign-in-action';
import { hasSessionCookie } from '@/lib/api/server';
import { cn } from '@/lib/utils';

import { NO_RELATION } from '../relations';
import { myOrgRelations } from '../server/relations';
import { OrgActionButtons } from './org-action-buttons';

/**
 * Public org sayfasının ve kartının eylem yeri (WEB-005). Sayfa gövdesi önbellekli ve anonimdir; bu bileşen önbelleğin
 * dışındaki `<Suspense>` deliğidir: oturum cookie'si yoksa giriş bağlantıları (dönüşte bu sayfa), varsa okurun
 * durumuyla (`listMyOrgRelations`, BE-122) başlayan istemci düğmeleri. Eylemler tarayıcıdan aynı origin'e. Yedek aynı
 * bağlantılardır ama oturum belli olana dek etkisizdir (`SESSION_PENDING_CLASS`, WEB-151).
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
  layout = 'page',
  name,
  cardTone = 'sessiz',
  more,
}: {
  orgId: string;
  /** Kuruluşun adı (başlıkta takip toast'ı). */
  name?: string;
  /** Kulüp sayfası: "Kulübe katıl" da gösterilir. */
  joinable: boolean;
  returnPath: string;
  pageOrgIds?: readonly string[];
  /**
   * `header`: kulüp/üniversite başlığı (WEB-100): "Takip et" birincil, yanında ikincil "Kulübe katıl" (A6), öteki
   * eylemler `⋯`'de.
   */
  layout?: 'page' | 'header';
  /**
   * `header`'da `⋯` menüsüne eklenen öğeler, okurun oturumuna göre (`signedIn`; oturumsuzken menü yalnız bunlarla
   * çizilir, D2). İşlev: oturum bu bileşende bir kez okunur, öğe cookie okumaz (önbellekli sayfa, `<Suspense>` yedeği).
   */
  more?: (signedIn: boolean) => ReactNode;
  /**
   * Kartta (`pageOrgIds`) "Takip et"in görünüşü: `sessiz` (S1 `koro-dugme--sessiz koro-dugme--kucuk`, kişi simgeli;
   * etkinlikte "Düzenleyen") ya da `birincil` (boş durumun tek düğmesi).
   */
  cardTone?: 'sessiz' | 'birincil';
}) {
  const card = pageOrgIds !== undefined;
  const cardVariant = cardTone === 'birincil' ? 'default' : 'secondary';
  const t = await getTranslations('follows.actions');
  const report = await getTranslations('feed.report');
  const signIn = (pending: boolean) =>
    layout === 'header' ? (
      <>
        <SignInAction returnPath={returnPath} appearance={{ variant: 'default' }} pending={pending}>
          <UserPlusIcon aria-hidden="true" />
          {t('follow')}
        </SignInAction>
        {joinable ? (
          <div data-slot="org-join">
            <SignInAction
              returnPath={returnPath}
              appearance={{ variant: 'outline' }}
              pending={pending}
            >
              {t('join')}
            </SignInAction>
          </div>
        ) : null}
        {more ? (
          <MoreActions label={t('more')} {...(pending ? { className: SESSION_PENDING_CLASS } : {})}>
            {more(false)}
          </MoreActions>
        ) : null}
      </>
    ) : (
      <ul className={cn(actionBarClassName, card && 'my-0', pending && SESSION_PENDING_CLASS)}>
        {joinable && !card ? (
          <li>
            <SignInAction returnPath={returnPath}>{t('join')}</SignInAction>
          </li>
        ) : null}
        <li>
          <SignInAction
            returnPath={returnPath}
            {...(card ? { appearance: { variant: cardVariant, size: 'sm' } } : {})}
          >
            {card && cardTone === 'sessiz' ? <UserPlusIcon aria-hidden="true" /> : null}
            {t('follow')}
          </SignInAction>
        </li>
        {card ? null : (
          <li>
            <SignInAction returnPath={returnPath}>{report('openOrg')}</SignInAction>
          </li>
        )}
      </ul>
    );
  return (
    <Suspense fallback={signIn(true)}>
      <ViewerActions
        orgId={orgId}
        joinable={joinable && !card}
        card={card}
        layout={layout}
        name={name}
        cardVariant={cardVariant}
        batch={pageOrgIds ?? [orgId]}
        signIn={signIn(false)}
        more={more}
      />
    </Suspense>
  );
}

async function ViewerActions({
  orgId,
  joinable,
  card,
  layout,
  name,
  cardVariant,
  batch,
  signIn,
  more,
}: {
  orgId: string;
  joinable: boolean;
  card: boolean;
  layout: 'page' | 'header';
  name?: string;
  cardVariant: 'default' | 'secondary';
  batch: readonly string[];
  signIn: ReactNode;
  more?: (signedIn: boolean) => ReactNode;
}) {
  if (!(await hasSessionCookie())) return signIn;
  const relations = await myOrgRelations(batch.includes(orgId) ? batch : [...batch, orgId]);
  if (!relations) return signIn;
  return (
    <OrgActionButtons
      orgId={orgId}
      joinable={joinable}
      followOnly={card}
      followVariant={cardVariant}
      layout={layout}
      name={name}
      initial={relations.get(orgId) ?? NO_RELATION}
      more={more?.(true)}
    />
  );
}
