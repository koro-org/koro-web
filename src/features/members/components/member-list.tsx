'use client';

import { useFormatter, useTranslations } from 'next-intl';

import { ActionButton } from '@/components/actions/action-button';
import { LoadMore } from '@/components/load-more';
import { ActionBar } from '@/components/ui/action-bar';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkRow } from '@/components/ui/link-row';
import { type MemberActor, memberActions } from '@/features/org/roles';
import { RoleName } from '@/features/org/components/role-name';
import { Link, useRouter } from '@/i18n/navigation';
import {
  approveJoinRequest,
  changeOrgMemberRole,
  listOrgMembers,
  rejectJoinRequest,
  removeOrgMember,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import type { ListOrgMembersParams, MemberDTO, MemberList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { MEMBERSHIPS_PATH, orgPanelPaths, type PanelKind } from '@/lib/routes';

import { ORG_PAGE_SIZE } from '@/features/org/list';

/**
 * Org üyeleri ve katılma talepleri (`listOrgMembers`; WEB-010). İlk sayfa sunucuda, devamı istemcide (`useCursorPages`;
 * imleç URL'ye girmez). Kişisel veri: yalnız Go'nun verdiği ad/soyad, rol, durum ve tarih; sorgu önbelleği yok (ham
 * istek fonksiyonları). Satır eylemleri (onay, ret, rol değişikliği, çıkarma) Go'da yetkilendirilir; başarıdan sonra
 * liste sunucuda yeniden okunur (`router.refresh()`). Rol değişince Go yeni üyelik açar (kimlik değişir).
 * Gösterilen bağlantı/düğmeler org türü + oturumdaki kullanıcının rol ipucuna göre (`memberActions`; WEB-016): üye kartı
 * yalnız kulüpte; rol değişikliği ve çıkarma 03 §5.2'deki rollere. İpucudur, karar yine Go'nun.
 */

export function MemberListView({
  orgId,
  kind,
  actor,
  filter,
  first,
}: {
  orgId: string;
  kind: PanelKind;
  actor: MemberActor;
  filter: Pick<ListOrgMembersParams, 'status' | 'role'>;
  first: MemberList;
}) {
  const t = useTranslations('members');
  const pages = useCursorPages(first, (cursor) =>
    listOrgMembers(orgId, { ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  if (pages.items.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <>
      <CardList>
        {pages.items.map((member) => (
          <CardListItem key={member.membership_id}>
            <MemberRow orgId={orgId} kind={kind} actor={actor} member={member} />
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}

function MemberRow({
  orgId,
  kind,
  actor,
  member,
}: {
  orgId: string;
  kind: PanelKind;
  actor: MemberActor;
  member: MemberDTO;
}) {
  const t = useTranslations('members');
  const tRoles = useTranslations('org.roles');
  const tUni = useTranslations('university.members');
  const format = useFormatter();
  const router = useRouter();
  const refresh = () => router.refresh();
  const name = `${member.user.first_name} ${member.user.last_name}`;
  const titleId = `member-${member.membership_id}`;
  const since = member.status === 'pending' ? member.requested_at : member.joined_at;
  const id = member.membership_id;
  const actions = memberActions(kind, actor, member.role);
  const self = kind === 'university' && !!actor.userId && actor.userId === member.user.user_id;
  return (
    <article aria-labelledby={titleId}>
      <h3 id={titleId}>
        {name} {self ? <Badge variant="secondary">{tUni('you')}</Badge> : null}
      </h3>
      <DescriptionList>
        <dt>{t('role')}</dt>
        <dd>
          <RoleName role={member.role} />
        </dd>
        <dt>{t('status')}</dt>
        <dd>
          <Badge variant={statusBadgeVariant(member.status)}>
            {t(`statuses.${member.status}`)}
          </Badge>
        </dd>
        {since ? (
          <>
            <dt>{member.status === 'pending' ? t('requestedAt') : t('joinedAt')}</dt>
            <dd>
              <time dateTime={since}>
                {format.dateTime(new Date(since), { dateStyle: 'medium' })}
              </time>
            </dd>
          </>
        ) : null}
      </DescriptionList>
      {member.status === 'pending' ? (
        <ActionBar className="my-0">
          <ActionButton
            run={async () => okData(await approveJoinRequest(orgId, id))}
            onDone={refresh}
          >
            {t('approve')}
          </ActionButton>
          <ActionButton
            run={async () => okData(await rejectJoinRequest(orgId, id))}
            confirm={t('rejectConfirm', { name })}
            onDone={refresh}
          >
            {t('reject')}
          </ActionButton>
        </ActionBar>
      ) : null}
      {member.status === 'active' ? (
        <>
          {actions.card ? (
            <LinkRow>
              <Link href={orgPanelPaths(kind, orgId).member(id)}>{t('cardLink', { name })}</Link>
            </LinkRow>
          ) : null}
          {/* Kendi görevi kişisel üyeliklerden bırakılır. Yönetici çıkarma işlemi ayrı kaydedilir. */}
          {self && member.role === 'university_rep' ? (
            <>
              <p className="text-sm text-muted-foreground">{tUni('leaveNote')}</p>
              <LinkRow>
                <Link href={MEMBERSHIPS_PATH}>{tUni('memberships')}</Link>
              </LinkRow>
            </>
          ) : null}
          {!self && (actions.roles.length > 0 || actions.remove) ? (
            <ActionBar className="my-0">
              {actions.roles.map((role) => (
                <ActionButton
                  key={role}
                  run={async () => okData(await changeOrgMemberRole(orgId, id, { role }))}
                  confirm={t('roleConfirm', { name, role: tRoles(role) })}
                  onDone={refresh}
                >
                  {t('makeRole', { role: tRoles(role) })}
                </ActionButton>
              ))}
              {actions.remove ? (
                <ActionButton
                  run={async () => okData(await removeOrgMember(orgId, id, {}))}
                  confirm={t('removeConfirm', { name })}
                  onDone={refresh}
                >
                  {t('remove')}
                </ActionButton>
              ) : null}
            </ActionBar>
          ) : null}
        </>
      ) : null}
    </article>
  );
}
