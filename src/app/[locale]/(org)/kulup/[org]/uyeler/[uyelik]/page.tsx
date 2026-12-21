import { notFound } from 'next/navigation';

import { PanelBaslik, PanelSayfa } from '@/components/koro/panel/panel-p2';
import { MemberCard } from '@/features/members/components/member-card';
import { fetchMine } from '@/features/me/server/fetch';
import { orgTitle } from '@/features/org/metadata';
import { openOrgPage, type OrgRouteParams } from '@/features/org/server/context';
import { guardOrgPage } from '@/features/org/server/guard';
import {
  getGetMemberCardUrl,
  type getMemberCardResponse,
} from '@/lib/api/generated/endpoints/students/students';
import { isUuid } from '@/lib/ids';

export const generateMetadata = orgTitle('memberCard');

/** Üye kartı (`getMemberCard`): yalnız etkin üye, yalnız Go'nun verdiği alanlar; değilse 404. */
export default async function Page({ params }: OrgRouteParams<{ uyelik: string }>) {
  const ctx = await openOrgPage(params, 'club');
  const { uyelik } = await params;
  if (!isUuid(uyelik)) notFound();
  return guardOrgPage(async () => {
    const card = await fetchMine<getMemberCardResponse>(getGetMemberCardUrl(ctx.orgId, uyelik));
    return (
      <main id="main">
        <PanelSayfa>
          <PanelBaslik id="member-card-title">{`${card.first_name} ${card.last_name}`}</PanelBaslik>
          <MemberCard card={card} />
        </PanelSayfa>
      </main>
    );
  });
}
