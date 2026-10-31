import { getTranslations } from 'next-intl/server';

import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Link } from '@/i18n/navigation';
import { CLUBS_PATH } from '@/features/public/paths';
import { COMPANY_CREATE_PATH, MEMBERSHIPS_PATH, orgPanelPaths, type PanelKind } from '@/lib/routes';

import { RoleName } from './role-name';

/**
 * Org seçici (`/kulup`, `/sirket`, `/universite`): yönettiğin org'lar (`listMyMemberships`, yönetim rolleri; ipucu).
 * Liste uzunsa (ilk sayfa dışında kalan) üyelikler sayfasına yönlendirilir. Şirket seçicide yeni şirket kaydı
 * bağlantısı (WEB-036) her zaman görünür; kimin kayıt açabileceğine Go karar verir.
 */
export async function OrgPicker({
  kind,
  items,
  more,
}: {
  kind: PanelKind;
  items: readonly { orgId: string; name: string; role: string }[];
  more: boolean;
}) {
  const t = await getTranslations('org.picker');
  return (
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
        <p>
          <Link href={MEMBERSHIPS_PATH}>{t('more')}</Link>
        </p>
      ) : null}
      {kind === 'company' ? (
        <p>
          <Link href={COMPANY_CREATE_PATH} className={buttonVariants()}>
            {t('createCompany')}
          </Link>
        </p>
      ) : null}
    </main>
  );
}
