import { getTranslations } from 'next-intl/server';

import { KulupBasligi } from '@/components/koro/kulup-basligi';
import { SosyalBaglantilar } from '@/components/koro/sosyal-baglantilar';
import { LinkTabs } from '@/components/ui/link-tabs';
import { Notice } from '@/components/ui/notice';
import { OrgActions } from '@/features/follows/components/org-actions';
import { labelOr } from '@/features/public/labels';
import { clubPath, orgPostsPath } from '@/features/public/paths';

import {
  CLUB_ABOUT_TAB,
  CLUB_TAB_PARAM,
  type ClubTab,
  clubSocialLinks,
  type ClubView,
} from '../view';

/**
 * Kulüp sayfalarının ortak başı (WEB-100): `KulupBasligi` (tek `h1`, doğrulama tiki yalnız sahiplenilmiş kulüpte,
 * 07 §6.3; sahiplenilmemiş kulüpte bant ya da olumsuz rozet yok), "Takip et" (birincil) + "Kulübe katıl" + `⋯`, sosyal
 * simgeler ve sekmeler: Etkinlikler · Hakkında (`?sekme=hakkinda`) · Duyurular (mevcut `/duyurular` rotası; duyuru
 * yoksa sekme yok). Askıdaki kulüpte eylem yok, durum uyarısı başlığın altında.
 */
export async function ClubHeader({
  club,
  tab,
  hasPosts,
}: {
  club: ClubView;
  tab: ClubTab;
  hasPosts: boolean;
}) {
  const [t, tPublic, tKoro, categories] = await Promise.all([
    getTranslations('clubs'),
    getTranslations('public'),
    getTranslations('koro.club'),
    getTranslations('clubs.categories'),
  ]);
  const { org } = club;
  const path = clubPath(org.slug);
  const postsPath = orgPostsPath(org.kind, org.slug);
  const followers =
    org.followerCount !== null ? tPublic('followers', { count: org.followerCount }) : undefined;
  const members =
    followers === undefined && club.memberCount !== null
      ? t('members', { count: club.memberCount })
      : undefined;
  return (
    <>
      <KulupBasligi
        data={{
          id: club.clubId,
          name: org.name,
          ...(org.logoUrl ? { logoUrl: org.logoUrl } : {}),
          verified: club.claimed,
          verifiedLabel: tKoro('verified'),
          meta: [
            club.university.shortName ?? club.university.name,
            labelOr(categories, club.category),
            followers ?? members,
          ],
        }}
        social={<SosyalBaglantilar links={clubSocialLinks(club)} label={t('social')} />}
        actions={
          org.suspended ? undefined : (
            <OrgActions orgId={org.orgId} joinable returnPath={path} layout="header" />
          )
        }
        tabs={
          <LinkTabs
            label={t('tabs.label')}
            value={tab}
            className="mb-0"
            items={[
              { value: 'events', href: path, label: t('tabs.events') },
              {
                value: 'about',
                href: `${path}?${CLUB_TAB_PARAM}=${CLUB_ABOUT_TAB}`,
                label: t('tabs.about'),
              },
              ...(postsPath && (hasPosts || tab === 'posts')
                ? [{ value: 'posts', href: postsPath, label: t('tabs.posts') }]
                : []),
            ]}
          />
        }
      />
      {org.suspended ? (
        <Notice role="status" variant="warning" className="mb-6">
          {tPublic('suspended')}
        </Notice>
      ) : null}
    </>
  );
}
