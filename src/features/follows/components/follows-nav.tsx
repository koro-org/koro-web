import { getTranslations } from 'next-intl/server';

import { SectionNav } from '@/features/me/components/section-nav';
import { CLUB_CLAIMS_PATH, FOLLOWS_PATH, MEMBERSHIPS_PATH, MUTES_PATH } from '@/lib/routes';

/** Takip ve üyelik sayfalarının sekmeleri. */
export async function FollowsNav({ current }: { current: string }) {
  const t = await getTranslations('follows.nav');
  return (
    <SectionNav
      label={t('label')}
      current={current}
      items={[
        { href: FOLLOWS_PATH, label: t('follows') },
        { href: MUTES_PATH, label: t('mutes') },
        { href: MEMBERSHIPS_PATH, label: t('memberships') },
        { href: CLUB_CLAIMS_PATH, label: t('clubClaims') },
      ]}
    />
  );
}
