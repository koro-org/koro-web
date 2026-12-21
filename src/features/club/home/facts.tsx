import { getTranslations } from 'next-intl/server';

import { YalinKart } from '@/components/koro/panel/panel-p2';
import { DescriptionList } from '@/components/ui/description-list';
import { LinkRow } from '@/components/ui/link-row';
import type { OrgContext } from '@/features/org/server/context';
import { clubPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import { loadClub } from '../server/club';

/**
 * Kısa kulüp özeti: yönetici olmayan üyenin ana sayfası. İçgörüleri Go'nun vermediği okurda da bu görünür (hassas
 * kulüpte platform personeli, iki adımlı doğrulaması eksik yönetici).
 */
export async function KulupOzeti({ ctx }: { ctx: OrgContext }) {
  const [t, tClubs, { data: club }] = await Promise.all([
    getTranslations('club.overview'),
    getTranslations('clubs'),
    loadClub(ctx.orgId),
  ]);
  const category = `categories.${club.category}` as never;
  return (
    <YalinKart className="gap-4 *:my-0">
      <DescriptionList>
        <dt>{tClubs('university')}</dt>
        <dd>{club.university.name}</dd>
        <dt>{tClubs('category')}</dt>
        <dd>{tClubs.has(category) ? tClubs(category) : club.category}</dd>
        <dt>{tClubs('joinPolicy')}</dt>
        <dd>{tClubs(`joinPolicies.${club.join_policy}`)}</dd>
        <dt>{t('members')}</dt>
        <dd>
          {club.membership_private
            ? t('membershipPrivate')
            : club.member_count === null
              ? t('fewMembers')
              : tClubs('members', { count: club.member_count })}
        </dd>
      </DescriptionList>
      {ctx.org.status === 'active' ? (
        <LinkRow>
          <Link href={clubPath(ctx.org.slug)}>{t('publicPage')}</Link>
        </LinkRow>
      ) : null}
    </YalinKart>
  );
}
