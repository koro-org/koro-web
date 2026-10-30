import { getTranslations } from 'next-intl/server';

import { FOLLOWING_PARAM } from '@/features/me/list';
import { SectionNav } from '@/features/me/components/section-nav';
import { FEED_PATH, HIDDEN_POSTS_PATH, SAVED_POSTS_PATH } from '@/lib/routes';

export const FOLLOWING_FEED_HREF = `${FEED_PATH}?${FOLLOWING_PARAM}=1`;

/** Duyurular sekmeleri: keşfet · takip ettiklerim · kaydedilenler · gizlediklerim. */
export async function FeedNav({ current }: { current: string }) {
  const t = await getTranslations('feed.nav');
  return (
    <SectionNav
      label={t('label')}
      current={current}
      items={[
        { href: FEED_PATH, label: t('discover') },
        { href: FOLLOWING_FEED_HREF, label: t('following') },
        { href: SAVED_POSTS_PATH, label: t('saved') },
        { href: HIDDEN_POSTS_PATH, label: t('hidden') },
      ]}
    />
  );
}
