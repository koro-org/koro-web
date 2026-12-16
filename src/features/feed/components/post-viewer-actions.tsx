import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { actionBarClassName } from '@/components/ui/action-bar';
import { SignInAction } from '@/features/public/components/sign-in-action';
import { hasSessionCookie } from '@/lib/api/server';

import { loadViewerPost } from '../viewer';
import { PostReaderActions } from './post-reader-actions';

/**
 * Public gönderi sayfasının okur eylemleri (WEB-035). Sayfa gövdesi cookie'siz anonim okumadır; bu bileşen istek
 * başına çizilen `<Suspense>` deliğidir (`RegistrationAction` kalıbı): cookie yoksa giriş bağlantıları (dönüşte bu
 * sayfa; Go'ya istek yok), varsa okurun beğeni/kayıt durumu önbelleksiz okunur ve eylemler çizilir. Go oturumu
 * geçersiz sayarsa (401) giriş bağlantıları.
 */
export async function PostViewerActions({
  postId,
  returnPath,
  likeCount,
}: {
  postId: string;
  returnPath: string;
  likeCount?: number;
}) {
  const t = await getTranslations('feed');
  const signIn = (
    <ul className={actionBarClassName}>
      <li>
        <SignInAction returnPath={returnPath}>{t('like')}</SignInAction>
      </li>
      <li>
        <SignInAction returnPath={returnPath}>{t('report.openPost')}</SignInAction>
      </li>
    </ul>
  );
  return (
    <Suspense fallback={signIn}>
      <ViewerActions postId={postId} signIn={signIn} likeCount={likeCount} />
    </Suspense>
  );
}

async function ViewerActions({
  postId,
  signIn,
  likeCount,
}: {
  postId: string;
  signIn: ReactNode;
  likeCount?: number;
}) {
  if (!(await hasSessionCookie())) return signIn;
  const state = await loadViewerPost(postId);
  if (!state.signedIn) return signIn;
  return (
    <PostReaderActions postId={postId} viewer={state.viewer} hide="status" likeCount={likeCount} />
  );
}
