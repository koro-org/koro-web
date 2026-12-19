import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { baglantiClassName, yanKartliClassName } from '@/components/koro/panel/sayfa';
import { companyTitle } from '@/features/company/metadata';
import { companyAdminHint } from '@/features/company/roles';
import { ContactRequestForm } from '@/features/contact-requests/components/contact-request-form';
import { isAnonId } from '@/features/discovery/anon-id';
import { AnonProfile } from '@/features/discovery/components/anon-profile';
import { fetchMine } from '@/features/me/server/fetch';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardCompanyStudentPage } from '@/features/org/server/guard';
import { Link } from '@/i18n/navigation';
import {
  getGetDiscoveryProfileUrl,
  type getDiscoveryProfileResponse,
} from '@/lib/api/generated/endpoints/discovery/discovery';
import {
  getListOrgEntitlementsUrl,
  type listOrgEntitlementsResponse,
} from '@/lib/api/generated/endpoints/entitlements/entitlements';
import {
  getListOrgPostsManageUrl,
  type listOrgPostsManageResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import { listOrgPostsManageQueryLimitMax } from '@/lib/api/generated/zod/feed/feed.zod';

export const generateMetadata = companyTitle('discoveryProfile');

/**
 * Takma adlı profil (WEB-013 `getDiscoveryProfile` → WEB-114 koro-design `aday.html`): "Keşfe dön", "Aday [kod]",
 * solda profil bölümleri, sağda "İletişim" kartı (talep formu yan panelde). Yolda yalnız şirketin takma adı (kimlik
 * değil). Sunucuda önbelleksiz; her okuma Go'da denetlenir. Başka şirketin takma adı ya da artık keşfedilemeyen
 * öğrenci 404 (`not-found.tsx`). Talebe şirketin yayımlanmış fırsat çağrılarından biri bağlanabilir (BE-127).
 */
export default async function Page({ params }: OrgRouteParams<{ profil: string }>) {
  const ctx = await openOrgPage(params, 'company');
  const { profil } = await params;
  if (!isAnonId(profil)) notFound();
  return guardCompanyStudentPage(ctx.org, async () => {
    const [t, tPosts, profile, calls, entitlements] = await Promise.all([
      getTranslations('discovery'),
      getTranslations('postsManage.form.kinds'),
      fetchMine<getDiscoveryProfileResponse>(getGetDiscoveryProfileUrl(ctx.orgId, profil)),
      ctx.management
        ? fetchMine<listOrgPostsManageResponse>(
            getListOrgPostsManageUrl(ctx.orgId, {
              status: ['published'],
              kind: 'opportunity_call',
              limit: listOrgPostsManageQueryLimitMax,
            }),
            { missing: [403] },
          )
        : null,
      ctx.management
        ? fetchMine<listOrgEntitlementsResponse>(
            getListOrgEntitlementsUrl(ctx.orgId, { limit: 1 }),
            { missing: [403] },
          )
        : null,
    ]);
    const opportunities = (calls?.items ?? []).map((p) => ({
      value: p.post_id,
      label: p.title || tPosts('opportunity_call'),
    }));
    const remaining = entitlements?.available.find(
      (a) => a.feature === 'contact_request',
    )?.remaining;
    return (
      <main id="main">
        <PanelSayfa genis>
          <p className="m-0">
            <Link href={ctx.paths.company.discovery} className={baglantiClassName}>
              {t('back')}
            </Link>
          </p>
          <PanelBaslik>{t('profile.title', { code: profile.anon_id })}</PanelBaslik>
          <div className={yanKartliClassName}>
            <AnonProfile profile={profile} />
            <aside
              aria-label={t('contactLabel')}
              className="min-[1100px]:sticky min-[1100px]:top-20"
            >
              {ctx.management ? (
                <ContactRequestForm
                  orgId={ctx.orgId}
                  anonId={profile.anon_id}
                  opportunities={opportunities}
                  admin={companyAdminHint(ctx.role)}
                  {...(remaining !== undefined ? { remaining } : {})}
                />
              ) : null}
            </aside>
          </div>
        </PanelSayfa>
      </main>
    );
  });
}
