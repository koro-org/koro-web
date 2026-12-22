'use client';

import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { BosDurum } from '@/components/koro/bos-durum';
import { OnayPenceresi } from '@/components/koro/panel/onay';
import { DurumCipi } from '@/components/koro/panel/panel-p2';
import { ikincilClassName } from '@/components/koro/panel/sayfa';
import { YanPanel } from '@/components/koro/panel/yan-panel';
import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { createDataTableColumnHelper, DataTable } from '@/components/ui/data-table';
import { SheetClose, SheetTrigger } from '@/components/ui/sheet';
import { toast } from '@/components/ui/toast';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { ASSIGNABLE_ROLES, type MemberActor, memberActions } from '@/features/org/roles';
import { useRouter } from '@/i18n/navigation';
import {
  changeOrgMemberRole,
  createOrgInvitation,
  listOrgInvitations,
  listOrgMembers,
  removeOrgMember,
  revokeOrgInvitation,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import type {
  InvitationDTO,
  InvitationList,
  ListOrgMembersParams,
  MemberDTO,
  MemberList,
} from '@/lib/api/generated/model';
import { CreateOrgInvitationBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Ayarlar → Ekip ve Davetler (koro-design `ayarlar.html` `adim=uyeler|davetler`; WEB-013 → WEB-114): iki bölüm, iki
 * tablo, "Davet et" yan paneli ortak. Kişisel veri (ad, davet e-postası) sunucuda önbelleksiz okunur, devamı istemcide
 * ham istekle (`useCursorPages`; imleç adreste değil). Satır eylemleri onay penceresinde (`OnayPenceresi`: Vazgeç ilk
 * odak); hangisinin gösterileceği rol ipucudur (`memberActions`: sahip satırında eylem yok), karar Go'nun.
 */
function useRoleLabel() {
  const t = useTranslations('company.settings.team.roles');
  const tRoles = useTranslations('org.roles');
  return (role: string) =>
    t.has(role as never)
      ? t(role as never)
      : tRoles.has(role as never)
        ? tRoles(role as never)
        : role;
}

/** Tablolarda kısa gün ("Sal 1 Ara"). */
function useShortDay() {
  const format = useFormatter();
  return (iso: string) =>
    format.dateTime(new Date(iso), { weekday: 'short', day: 'numeric', month: 'short' });
}

const B = CreateOrgInvitationBody.shape;
const inviteSchema = z.object({ email: filled(B.email), role: B.role });
const INVITE_ROLES = ASSIGNABLE_ROLES.company;

/** "Davet et" (`createOrgInvitation`; 7 gün geçerli, `Idempotency-Key` gövdeye bağlı): başarıda Davetler bölümüne. */
export function InviteSheet({ orgId }: { orgId: string }) {
  const t = useTranslations('company.settings.team.invite');
  const [open, setOpen] = useState(false);
  return (
    <YanPanel
      open={open}
      onOpenChange={setOpen}
      title={t('title')}
      trigger={
        <SheetTrigger asChild>
          <button type="button" className={buttonVariants({ size: 'sm' })}>
            {t('open')}
          </button>
        </SheetTrigger>
      }
    >
      <InviteForm orgId={orgId} onSent={() => setOpen(false)} />
    </YanPanel>
  );
}

function InviteForm({ orgId, onSent }: { orgId: string; onSent: () => void }) {
  const t = useTranslations('company.settings.team.invite');
  const roleLabel = useRoleLabel();
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(inviteSchema, { email: '', role: 'recruiter' });
  return (
    <ApiForm
      id="davet"
      form={form}
      aria-label={t('title')}
      labels={{ email: t('email'), role: t('role') }}
      submit={(body) =>
        guard(async () =>
          okData(await createOrgInvitation(orgId, body, { headers: idempotency.headers(body) })),
        )
      }
      onSuccess={() => {
        idempotency.reset();
        onSent();
        toast.success(t('sent'));
        router.push(orgPanelPaths('company', orgId).invitations);
        router.refresh();
      }}
    >
      <div className="flex flex-col gap-4">
        <TextField
          name="email"
          type="email"
          autoComplete="off"
          spellCheck={false}
          hint={t('emailHint')}
          required
        />
        <RadioGroup
          name="role"
          options={INVITE_ROLES.map((value) => ({ value, label: roleLabel(value) }))}
          required
        />
        <p className={ikincilClassName}>{t('rolesNote')}</p>
        <div className="flex flex-wrap gap-3 border-t pt-4">
          <SheetClose asChild>
            <button
              type="button"
              autoFocus
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              {t('cancel')}
            </button>
          </SheetClose>
          <SubmitButton>{t('submit')}</SubmitButton>
        </div>
      </div>
    </ApiForm>
  );
}

const memberCol = createDataTableColumnHelper<MemberDTO>();

/** Ekip tablosu: Ad (+ "Sen") · Rol · Katılım · eylemler (yalnız yöneticiye). E-posta sözleşmede yok, çizilmez. */
export function CompanyMemberTable({
  orgId,
  userId,
  actor,
  manage,
  filter,
  first,
}: {
  orgId: string;
  /** Oturumdaki kullanıcı ("Sen" çipi). */
  userId: string;
  actor: MemberActor;
  /** Eylem sütunu (yönetici ipucu; recruiter'da yok). */
  manage: boolean;
  filter: Pick<ListOrgMembersParams, 'status'>;
  first: MemberList;
}) {
  const t = useTranslations('company.settings.team');
  const roleLabel = useRoleLabel();
  const shortDay = useShortDay();
  const router = useRouter();
  const pages = useCursorPages(first, (cursor) =>
    listOrgMembers(orgId, { ...filter, limit: ORG_PAGE_SIZE, cursor }),
  );
  const nameOf = (m: MemberDTO) => `${m.user.first_name} ${m.user.last_name}`;
  const columns = [
    memberCol.accessor((m) => nameOf(m), {
      id: 'name',
      header: t('columns.name'),
      meta: { rowHeader: true },
      cell: (c) => (
        <span className="inline-flex flex-wrap items-center gap-2 font-semibold">
          {c.getValue()}
          {c.row.original.user.user_id === userId ? <DurumCipi>{t('you')}</DurumCipi> : null}
        </span>
      ),
    }),
    memberCol.accessor('role', { header: t('columns.role'), cell: (c) => roleLabel(c.getValue()) }),
    memberCol.accessor('joined_at', {
      header: t('columns.joined'),
      cell: (c) => {
        const value = c.getValue();
        return value ? <time dateTime={value}>{shortDay(value)}</time> : '—';
      },
    }),
    ...(manage
      ? [
          memberCol.display({
            id: 'actions',
            header: () => <span className="sr-only">{t('columns.actions')}</span>,
            meta: { label: t('columns.actions') },
            cell: (c) => {
              const m = c.row.original;
              const actions = memberActions('company', actor, m.role);
              if (m.user.user_id === userId || (actions.roles.length === 0 && !actions.remove)) {
                return (
                  <span className={ikincilClassName} aria-label={t('noActions')}>
                    —
                  </span>
                );
              }
              const name = nameOf(m);
              return (
                <span className="flex flex-wrap gap-2">
                  {actions.roles.map((role) => (
                    <OnayPenceresi
                      key={role}
                      trigger={
                        <>
                          {t('makeRole', { role: roleLabel(role) })}
                          <span className="sr-only">: {name}</span>
                        </>
                      }
                      title={t('roleTitle')}
                      body={t('roleBody', { name, role: roleLabel(role) })}
                      confirm={t('makeRole', { role: roleLabel(role) })}
                      cancel={t('cancel')}
                      tone="birincil"
                      run={async () =>
                        okData(await changeOrgMemberRole(orgId, m.membership_id, { role }))
                      }
                      onDone={() => {
                        toast.success(t('roleChanged'));
                        router.refresh();
                      }}
                    />
                  ))}
                  {actions.remove ? (
                    <OnayPenceresi
                      trigger={
                        <>
                          {t('remove')}
                          <span className="sr-only">: {name}</span>
                        </>
                      }
                      title={t('removeTitle')}
                      body={t('removeBody')}
                      confirm={t('remove')}
                      cancel={t('cancel')}
                      run={async () => okData(await removeOrgMember(orgId, m.membership_id, {}))}
                      onDone={() => {
                        toast.success(t('removed'));
                        router.refresh();
                      }}
                    />
                  ) : null}
                </span>
              );
            },
          }),
        ]
      : []),
  ];
  return (
    <>
      <DataTable
        caption={t('caption')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(m) => m.membership_id}
        rowLabel={nameOf}
        columnToggle={false}
      />
      <LoadMore pages={pages} />
    </>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

const invCol = createDataTableColumnHelper<InvitationDTO>();

/**
 * Bekleyen davetler: E-posta · Rol · Gönderildi ("Sal 1 Ara") · Geçerlilik ("N gün kaldı"; Go'nun `expires_at`'inden) ·
 * "Daveti geri çek".
 */
export function CompanyInvitationTable({ orgId, first }: { orgId: string; first: InvitationList }) {
  const t = useTranslations('company.settings.invitations');
  const roleLabel = useRoleLabel();
  const shortDay = useShortDay();
  const now = useNow();
  const router = useRouter();
  const pages = useCursorPages(first, (cursor) =>
    listOrgInvitations(orgId, { limit: ORG_PAGE_SIZE, cursor }),
  );
  const columns = [
    invCol.accessor('email', {
      header: t('columns.email'),
      meta: { rowHeader: true },
      cell: (c) => <span className="font-semibold wrap-anywhere">{c.getValue()}</span>,
    }),
    invCol.accessor('role', { header: t('columns.role'), cell: (c) => roleLabel(c.getValue()) }),
    invCol.accessor('created_at', {
      header: t('columns.sent'),
      cell: (c) => (
        <time dateTime={c.getValue()} className="whitespace-nowrap">
          {shortDay(c.getValue())}
        </time>
      ),
    }),
    invCol.accessor('expires_at', {
      header: t('columns.expires'),
      cell: (c) => {
        const days = Math.ceil((new Date(c.getValue()).getTime() - now.getTime()) / DAY_MS);
        return days > 0 ? t('daysLeft', { count: days }) : t('expired');
      },
    }),
    invCol.display({
      id: 'actions',
      header: () => <span className="sr-only">{t('columns.actions')}</span>,
      meta: { label: t('columns.actions') },
      cell: (c) => (
        <OnayPenceresi
          trigger={
            <>
              {t('revoke')}
              <span className="sr-only">: {c.row.original.email}</span>
            </>
          }
          title={t('revokeTitle')}
          body={t('revokeBody')}
          confirm={t('revoke')}
          cancel={t('cancel')}
          run={async () => okData(await revokeOrgInvitation(orgId, c.row.original.invitation_id))}
          onDone={() => {
            toast.success(t('revoked'));
            router.refresh();
          }}
        />
      ),
    }),
  ];
  if (pages.items.length === 0) {
    return <BosDurum kind="start" title={t('empty')} description={t('emptyBody')} />;
  }
  return (
    <>
      <DataTable
        caption={t('caption')}
        captionHidden
        columns={columns}
        data={pages.items}
        getRowId={(i) => i.invitation_id}
        rowLabel={(i) => i.email}
        columnToggle={false}
      />
      <LoadMore pages={pages} />
    </>
  );
}
