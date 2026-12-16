import { ArrowLeftIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { ToggleAction } from '@/features/me/components/toggle-action';
import { Link } from '@/i18n/navigation';
import { FEED_PATH } from '@/lib/routes';

/** Gönderi sayfasının geri bağlantısı (koro-design B11 `koro-detay__geri`: "Duyurular"; WEB-111). */
export async function PostBackLink() {
  const t = await getTranslations('feed');
  return (
    <p className="mt-2 mb-4">
      <Link
        href={FEED_PATH}
        className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-foreground no-underline [&_svg]:size-[18px]"
      >
        <ArrowLeftIcon aria-hidden="true" />
        {t('title')}
      </Link>
    </p>
  );
}

/**
 * Gönderi sayfasının birincil eylemi (koro-design B11 "Takip et", WEB-111): yazarı takip et / bırak (idempotent,
 * `followOrg`). Okurun takip durumu gönderi yanıtında yok: açma eylemiyle başlar (zaten takip ediyorsa zararsız).
 */
export async function FollowAuthor({ orgId, name }: { orgId: string; name: string }) {
  const t = await getTranslations('follows.actions');
  const tf = await getTranslations('feed');
  return (
    <div className="mt-4" aria-label={tf('followAuthor', { name })} role="group">
      <ToggleAction
        on={{ kind: 'follow', orgId }}
        off={{ kind: 'unfollow', orgId }}
        labels={{
          turnOn: t('follow'),
          turnOff: t('unfollow'),
          onStatus: t('followed'),
          offStatus: t('unfollowed'),
        }}
        appearance={{
          on: { variant: 'secondary', size: 'sm' },
          off: { variant: 'secondary', size: 'sm' },
        }}
      />
    </div>
  );
}
