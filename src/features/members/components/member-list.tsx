'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useId } from 'react';

import { ActionButton } from '@/components/actions/action-button';
import { LoadMore } from '@/components/load-more';
import { ActionBar } from '@/components/ui/action-bar';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { fieldClasses } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { LinkRow } from '@/components/ui/link-row';
import { type MemberActor, memberActions } from '@/features/org/roles';
import { RoleName } from '@/features/org/components/role-name';
import { Link, useRouter } from '@/i18n/navigation';
import {
  approveJoinRequest,
  changeOrgMemberRole,
  rejectJoinRequest,
  removeOrgMember,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import type { MemberDTO, MemberList } from '@/lib/api/generated/model';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { MEMBERSHIPS_PATH, orgPanelPaths, type PanelKind } from '@/lib/routes';

import { ORG_PAGE_SIZE } from '@/features/org/list';

import { MEMBER_SEARCH_MAX } from '../search';
import { type MemberFilter, useMemberSearch } from '../use-member-search';

/**
 * Org üyeleri ve katılma talepleri (`listOrgMembers`; WEB-010). İlk sayfa sunucuda, devamı istemcide (`useCursorPages`;
 * imleç URL'ye girmez). Kişisel veri: yalnız Go'nun verdiği ad/soyad, rol, durum ve tarih; sorgu önbelleği yok (ham
 * istek fonksiyonları). Satır eylemleri (onay, ret, rol değişikliği, çıkarma) Go'da yetkilendirilir; başarıdan sonra
 * liste sunucuda yeniden okunur (`router.refresh()`). Rol değişince Go yeni üyelik açar (kimlik değişir).
 * Gösterilen bağlantı/düğmeler org türü + oturumdaki kullanıcının rol ipucuna göre (`memberActions`; WEB-016): üye kartı
 * yalnız kulüpte; rol değişikliği ve çıkarma 03 §5.2'deki rollere. İpucudur, karar yine Go'nun.
 *
 * WEB-177 (`kulup-uyeler`): listenin başında ada göre arama; satır tek satırlık özet (rol · katılım tarihi); yetki
 * değiştirme ve çıkarma seçilen üyenin "işlemler" açılırında, üyeyi okumak için yetki işlemine dokunmak gerekmez.
 * Katılma talebinin onay/ret düğmeleri görünür kalır (asıl iş odur).
 * WEB-190: arama bütün üyelerde, Go'da (`useMemberSearch` → `queryOrgMembers`, BE-285; aynı durum/rol süzgeciyle).
 * Değer adrese yazılmaz. Seyrek eşleşmede Go kısa (boş da olabilir) sayfa + `next_cursor` verir: "daha fazla" kalır ve
 * sonuç satırı aramanın sürdüğünü söyler.
 */

export function MemberListView({
  orgId,
  kind,
  actor,
  filter,
  first,
  pageSize = ORG_PAGE_SIZE,
}: {
  orgId: string;
  kind: PanelKind;
  actor: MemberActor;
  filter: MemberFilter;
  first: MemberList;
  /** İlk sayfayı okuyan sayfayla aynı boy: devam sayfaları ve aramanın sayfaları. */
  pageSize?: number;
}) {
  const t = useTranslations('members');
  const { tk } = useKeyTranslator();
  const searchId = useId();
  const search = useMemberSearch({ orgId, filter, pageSize, first });
  const pages = useCursorPages(search.source.first, search.source.fetchPage);
  if (first.items.length === 0) return <EmptyState title={t('empty')} />;
  const { state } = search;
  const failed = state.phase === 'failed';
  const shown = failed ? [] : pages.items;
  const status =
    state.phase === 'short'
      ? t('search.short')
      : state.phase === 'searching'
        ? t('search.searching')
        : state.phase === 'found'
          ? pages.hasMore
            ? t('search.resultsMore', { count: pages.items.length })
            : t('search.results', { count: pages.items.length })
          : null;
  return (
    <>
      <div className={fieldClasses.root}>
        <label htmlFor={searchId} className={fieldClasses.label}>
          {t('search.label')}
        </label>
        <Input
          id={searchId}
          type="search"
          autoComplete="off"
          maxLength={MEMBER_SEARCH_MAX}
          value={search.value}
          onChange={(event) => search.setValue(event.target.value)}
        />
        <p role="status" className={fieldClasses.hint}>
          {status}
        </p>
        {failed ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {tk(state.errorKey)}
          </p>
        ) : null}
      </div>
      {shown.length > 0 ? (
        <CardList aria-busy={state.phase === 'searching' || undefined}>
          {shown.map((member) => (
            <CardListItem key={member.membership_id}>
              <MemberRow orgId={orgId} kind={kind} actor={actor} member={member} />
            </CardListItem>
          ))}
        </CardList>
      ) : null}
      {failed ? null : <LoadMore pages={pages} />}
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
      {/* Tek satır özet: rol · (talep|katılım) tarihi; durum yalnız üye değilse (talep, sona eren). */}
      <p className="text-sm text-muted-foreground">
        <RoleName role={member.role} />
        {since ? (
          <>
            {' · '}
            {member.status === 'pending' ? t('requestedAt') : t('joinedAt')}:{' '}
            <time dateTime={since}>
              {format.dateTime(new Date(since), { dateStyle: 'medium' })}
            </time>
          </>
        ) : null}
        {member.status === 'active' ? null : (
          <>
            {' '}
            <Badge variant={statusBadgeVariant(member.status)}>
              {t(`statuses.${member.status}`)}
            </Badge>
          </>
        )}
      </p>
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
            <details>
              <summary className="cursor-pointer py-2 font-medium">
                {t('manageToggle', { name })}
              </summary>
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
            </details>
          ) : null}
        </>
      ) : null}
    </article>
  );
}
