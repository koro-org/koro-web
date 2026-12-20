import { getLocale, getTranslations } from 'next-intl/server';

import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkRow } from '@/components/ui/link-row';
import { Link, redirect } from '@/i18n/navigation';
import { CLUBS_PATH } from '@/features/public/paths';
import { COMPANY_CREATE_PATH, MEMBERSHIPS_PATH, orgPanelPaths, type PanelKind } from '@/lib/routes';

import { soleOrg } from '../roles';
import { OrgSiteFrame } from './org-site-frame';
import { RoleName } from './role-name';

/**
 * Org seçici (`/kulup`, `/sirket`, `/universite`): yönettiğin org'lar (`listMyMemberships`, yönetim rolleri; ipucu).
 * Liste uzunsa (ilk sayfa dışında kalan) üyelikler sayfasına yönlendirilir. Şirket seçicide yeni şirket kaydı
 * bağlantısı (WEB-036) her zaman görünür; kimin kayıt açabileceğine Go karar verir. Tek kurumu olan kullanıcı doğrudan
 * o kurumun paneline gider (07 §3.3, WEB-096). Seçici kurum panelinin dışındadır: oturumlu site çerçevesi
 * (`OrgSiteFrame`).
 */
export async function OrgPicker({
  kind,
  items,
  more,
}: {
  kind: PanelKind;
  /** `university`: kulübün üniversitesi (kısa adı), aynı adlı kulüpleri ayırır (WEB-178, K12). */
  items: readonly { orgId: string; name: string; role: string; university?: string }[];
  more: boolean;
}) {
  const sole = soleOrg(items, more);
  if (sole) redirect({ href: orgPanelPaths(kind, sole.orgId).home, locale: await getLocale() });
  const t = await getTranslations('org.picker');
  return (
    <OrgSiteFrame>
      <main id="main">
        <h1>{t(`titles.${kind}`)}</h1>
        {items.length > 0 ? (
          <CardList columns={2}>
            {items.map((item) => (
              <CardListItem key={item.orgId}>
                <Link
                  href={orgPanelPaths(kind, item.orgId).home}
                  className="text-lg font-semibold text-primary hover:underline"
                >
                  {item.name}
                </Link>
                {item.university ? (
                  <span className="text-sm text-muted-foreground">{item.university}</span>
                ) : null}
                <Badge>
                  <RoleName role={item.role} />
                </Badge>
              </CardListItem>
            ))}
          </CardList>
        ) : (
          <>
            <EmptyState
              title={t(`empty.${kind}`)}
              action={
                kind === 'club' ? (
                  <Link href={CLUBS_PATH} className={buttonVariants({ variant: 'outline' })}>
                    {t('findClub')}
                  </Link>
                ) : null
              }
            />
          </>
        )}
        {more ? (
          <LinkRow>
            <Link href={MEMBERSHIPS_PATH}>{t('more')}</Link>
          </LinkRow>
        ) : null}
        {kind === 'company' ? (
          <p>
            <Link href={COMPANY_CREATE_PATH} className={buttonVariants()}>
              {t('createCompany')}
            </Link>
          </p>
        ) : null}
      </main>
    </OrgSiteFrame>
  );
}
