'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { RoleName } from '@/features/org/components/role-name';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import { ASSIGNABLE_ROLES } from '@/features/org/roles';
import { useRouter } from '@/i18n/navigation';
import {
  createOrgInvitation,
  listOrgInvitations,
  revokeOrgInvitation,
} from '@/lib/api/generated/endpoints/orgs/orgs';
import type { InvitationList } from '@/lib/api/generated/model';
import { CreateOrgInvitationBody } from '@/lib/api/generated/zod/orgs/orgs.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import type { PanelKind } from '@/lib/routes';

/**
 * Org davetleri (WEB-010): açık davetler (`listOrgInvitations`; e-posta kişisel veridir: sunucuda önbelleksiz, devamı
 * istemcide ham istekle), yeni davet (`createOrgInvitation`; 7 gün geçerli, yalnız o adresin hesabı kabul eder) ve
 * geri alma. Kulüp yöneticisi rolü yalnız doğrulanmış reşit öğrenciye verilir (Go: kabulde denetlenir).
 */
const B = CreateOrgInvitationBody.shape;
const schema = z.object({ email: filled(B.email), role: B.role });

export function InvitationForm({ orgId, kind }: { orgId: string; kind: PanelKind }) {
  const t = useTranslations('members.invitations');
  const tRoles = useTranslations('org.roles');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const roles = ASSIGNABLE_ROLES[kind];
  const [sent, setSent] = useState(false);
  const form = useApiForm(schema, { email: '', role: roles[0] });
  return (
    <SectionCard aria-labelledby="invite-title">
      <h2 id="invite-title">{t('newTitle')}</h2>
      <p>{t('newIntro')}</p>
      <p role="status" className="text-sm font-medium text-success">
        {sent ? t('sent') : null}
      </p>
      <ApiForm
        id="invite"
        form={form}
        labels={{ email: t('email'), role: t('role') }}
        submit={(body) =>
          guard(async () => {
            setSent(false);
            return okData(
              await createOrgInvitation(orgId, body, { headers: idempotency.headers(body) }),
            );
          })
        }
        onSuccess={() => {
          idempotency.reset();
          form.reset({ email: '', role: roles[0] });
          setSent(true);
          router.refresh();
        }}
      >
        <TextField name="email" type="email" autoComplete="off" spellCheck={false} required />
        <SelectField
          name="role"
          options={roles.map((value) => ({ value, label: tRoles(value) }))}
          required
        />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

export function InvitationListView({ orgId, first }: { orgId: string; first: InvitationList }) {
  const t = useTranslations('members.invitations');
  const format = useFormatter();
  const router = useRouter();
  const pages = useCursorPages(first, (cursor) =>
    listOrgInvitations(orgId, { limit: ORG_PAGE_SIZE, cursor }),
  );
  return (
    <section aria-labelledby="invitations-title">
      <h2 id="invitations-title">{t('listTitle')}</h2>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((inv) => (
          <CardListItem key={inv.invitation_id}>
            <p>
              {inv.email} · <RoleName role={inv.role} /> ·{' '}
              {t('sentAt', {
                date: format.dateTime(new Date(inv.created_at), { dateStyle: 'medium' }),
              })}{' '}
              ·{' '}
              {t('expires', {
                date: format.dateTime(new Date(inv.expires_at), {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                }),
              })}
            </p>
            <ActionButton
              run={async () => okData(await revokeOrgInvitation(orgId, inv.invitation_id))}
              confirm={t('revokeConfirm', { email: inv.email })}
              onDone={() => router.refresh()}
            >
              {t('revoke')}
            </ActionButton>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </section>
  );
}
