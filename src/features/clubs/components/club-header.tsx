import { getTranslations } from 'next-intl/server';

import { KulupBasligi } from '@/components/koro/kulup-basligi';
import { LinkTabs } from '@/components/ui/link-tabs';
import { Notice } from '@/components/ui/notice';
import { ShareButton } from '@/features/events/components/share-button';
import { OrgActions } from '@/features/follows/components/org-actions';
import { labelOr } from '@/features/public/labels';
import { clubPath, orgPostsPath } from '@/features/public/paths';

import { CLUB_ABOUT_TAB, CLUB_TAB_PARAM, type ClubTab, type ClubView } from '../view';

/**
 * Kulüp sayfalarının ortak başı (koro-design S1 `koro-profil-basligi`; WEB-100 → WEB-109): `KulupBasligi` (tek `h1`,
 * doğrulama tiki yalnız sahiplenilmiş kulüpte, 07 §6.3), "Üniversite · Kategori", "Takip et" (birincil; bırakma onaylı)
 * + paylaş simgesi + `⋯` (katıl, sessize al, şikâyet) ve sekmeler: Etkinlikler · Hakkında (`?sekme=hakkinda`) ·
 * Duyurular (duyuru yoksa sekme yok). Askıdaki kulüpte eylem yok, durum uyarısı başlığın altında.
 */
export async function ClubHeader({
  club,
  tab,
  hasPosts,
  url,
}: {
  club: ClubView;
  tab: ClubTab;
  hasPosts: boolean;
  /** Sayfanın kanonik adresi (paylaş). */
  url: string;
}) {
  const [t, tPublic, tKoro, tDetail, categories] = await Promise.all([
    getTranslations('clubs'),
    getTranslations('public'),
    getTranslations('koro.club'),
    getTranslations('events.detail'),
    getTranslations('clubs.categories'),
  ]);
  const { org } = club;
  const path = clubPath(org.slug);
  const postsPath = orgPostsPath(org.kind, org.slug);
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
          ],
        }}
        actions={
          org.suspended ? undefined : (
            <>
              <OrgActions
                orgId={org.orgId}
                joinable
                returnPath={path}
                layout="header"
                name={org.name}
              />
              <ShareButton
                url={url}
                title={org.name}
                label={tDetail('share')}
                copied={tDetail('linkCopied')}
              />
            </>
          )
        }
        tabs={
          <LinkTabs
            label={t('tabs.label')}
            value={tab}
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
        <Notice role="status" variant="warning" className="mt-4">
          {tPublic('suspended')}
        </Notice>
      ) : null}
    </>
  );
}
