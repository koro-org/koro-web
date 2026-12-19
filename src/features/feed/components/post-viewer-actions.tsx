import { BookmarkIcon, HeartIcon, MoreHorizontalIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { SESSION_PENDING_CLASS, signInHref } from '@/features/public/components/sign-in-action';
import { Link } from '@/i18n/navigation';
import { hasSessionCookie } from '@/lib/api/server';
import { cn } from '@/lib/utils';

import { loadViewerPost } from '../viewer';
import { postActionIconClassName, postActionsRowClassName } from './post-action-styles';
import { PostReaderActions } from './post-reader-actions';

/**
 * Public gönderi sayfasının okur eylemleri (WEB-035). Sayfa gövdesi cookie'siz anonim okumadır; bu bileşen istek
 * başına çizilen `<Suspense>` deliğidir (`RegistrationAction` kalıbı): cookie yoksa giriş bağlantıları (dönüşte bu
 * sayfa; Go'ya istek yok), varsa okurun beğeni/kayıt durumu önbelleksiz okunur ve eylemler çizilir. Go oturumu
 * geçersiz sayarsa (401) giriş bağlantıları. Yedekteki bağlantılar etkisiz (`SESSION_PENDING_CLASS`, WEB-151).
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
  // Anonim okur: oturumlu okurun eylem satırıyla aynı görünüm (kalp + sayı, yer imi, `⋯`); her biri girişe, dönüşte
  // bu sayfaya götürür (Go'ya istek yok).
  const href = signInHref(returnPath);
  const signIn = (pending: boolean) => (
    <div className={cn(postActionsRowClassName, pending && SESSION_PENDING_CLASS)}>
      <Link href={href} rel="nofollow" className={postActionIconClassName}>
        <HeartIcon aria-hidden="true" />
        <span className="sr-only">{t('like')}</span>
        {likeCount !== undefined ? (
          <span>
            {likeCount}
            <span className="sr-only"> {t('likesSuffix')}</span>
          </span>
        ) : null}
      </Link>
      <Link href={href} rel="nofollow" className={postActionIconClassName}>
        <BookmarkIcon aria-hidden="true" />
        <span className="sr-only">{t('saveToList')}</span>
      </Link>
      <Link
        href={href}
        rel="nofollow"
        className={buttonVariants({ variant: 'secondary', size: 'icon', className: 'ml-auto' })}
      >
        <MoreHorizontalIcon aria-hidden="true" />
        <span className="sr-only">{t('report.openPost')}</span>
      </Link>
    </div>
  );
  return (
    <Suspense fallback={signIn(true)}>
      <ViewerActions postId={postId} signIn={signIn(false)} likeCount={likeCount} />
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
