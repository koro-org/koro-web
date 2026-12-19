import { ArrowLeftIcon, UserPlusIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { type ReactNode, Suspense } from 'react';

import { FollowButton } from '@/features/follows/components/follow-button';
import { SignInAction } from '@/features/public/components/sign-in-action';
import { Link } from '@/i18n/navigation';
import { hasSessionCookie } from '@/lib/api/server';
import { FEED_PATH } from '@/lib/routes';

/** Gönderi sayfasının geri bağlantısı (koro-design B11 `koro-detay__geri`: "Duyurular"; WEB-111). */
export async function PostBackLink() {
  const t = await getTranslations('feed');
  return (
    <p className="-mt-1 mb-4">
      <Link
        href={FEED_PATH}
        className="inline-flex min-h-11 items-center gap-1.5 text-[15px] font-semibold text-foreground no-underline [&_svg]:size-[18px]"
      >
        <ArrowLeftIcon aria-hidden="true" />
        {t('title')}
      </Link>
    </p>
  );
}

/**
 * Gönderi sayfasının eylemi (koro-design B11 `koro-gonderi-takip`, WEB-111): yazarı takip et / bırak; başlıktaki düğmenin
 * aynısı, sessiz (simgeli, bırakma onaylı). Okurun takip durumu gönderi yanıtında yok: açma eylemiyle başlar (zaten takip ediyorsa zararsız).
 */
export async function FollowAuthor({ orgId, name }: { orgId: string; name: string }) {
  const tf = await getTranslations('feed');
  return (
    <div className="mt-4" aria-label={tf('followAuthor', { name })} role="group">
      <FollowButton orgId={orgId} name={name} initial={false} size="sm" tone="secondary" />
    </div>
  );
}

/**
 * Public gönderi sayfasında "Takip et" (koro-design B11): oturum cookie'si yoksa girişe (dönüşte bu sayfa) götüren
 * bağlantı, varsa `FollowAuthor`. Sayfa gövdesi anonim ve önbellekli olduğundan istek başına `<Suspense>` deliği;
 * yedekteki bağlantı etkisiz (`SESSION_PENDING_CLASS`, WEB-151).
 */
export async function PublicFollowAuthor({
  orgId,
  name,
  returnPath,
}: {
  orgId: string;
  name: string;
  returnPath: string;
}) {
  const t = await getTranslations('follows.actions');
  const signIn = (pending: boolean) => (
    <div className="mt-4">
      <SignInAction
        returnPath={returnPath}
        appearance={{ variant: 'secondary', size: 'sm' }}
        pending={pending}
      >
        <UserPlusIcon aria-hidden="true" />
        {t('follow')}
      </SignInAction>
    </div>
  );
  return (
    <Suspense fallback={signIn(true)}>
      <FollowOrSignIn orgId={orgId} name={name} signIn={signIn(false)} />
    </Suspense>
  );
}

async function FollowOrSignIn({
  orgId,
  name,
  signIn,
}: {
  orgId: string;
  name: string;
  signIn: ReactNode;
}) {
  if (!(await hasSessionCookie())) return signIn;
  return <FollowAuthor orgId={orgId} name={name} />;
}
