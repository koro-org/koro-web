import { getTranslations } from 'next-intl/server';

import { orgPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

/** Org adı: public sayfası varsa bağlantı, doğrulanmışsa rozet metni. */
export async function OrgName({
  org,
}: {
  org: { kind: string; name: string; slug?: string; verified?: boolean };
}) {
  const t = await getTranslations('follows');
  const path = org.slug ? orgPath(org.kind, org.slug) : undefined;
  return (
    <>
      {path ? <Link href={path}>{org.name}</Link> : org.name}
      {org.verified ? ` · ${t('verified')}` : null}
    </>
  );
}
