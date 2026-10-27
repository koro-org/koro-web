import { getTranslations } from 'next-intl/server';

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
        <ul>
          {items.map((item) => (
            <li key={item.orgId}>
              <Link href={orgPanelPaths(kind, item.orgId).home}>{item.name}</Link> ·{' '}
              <RoleName role={item.role} />
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p>{t(`empty.${kind}`)}</p>
          {kind === 'club' ? (
            <p>
              <Link href={CLUBS_PATH}>{t('findClub')}</Link>
            </p>
          ) : null}
        </>
      )}
      {more ? (
        <p>
          <Link href={MEMBERSHIPS_PATH}>{t('more')}</Link>
        </p>
      ) : null}
      {kind === 'company' ? (
        <p>
          <Link href={COMPANY_CREATE_PATH}>{t('createCompany')}</Link>
        </p>
      ) : null}
    </main>
  );
}
