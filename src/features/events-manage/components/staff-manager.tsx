'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton, TextField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { useRouter } from '@/i18n/navigation';
import {
  addEventStaff,
  removeEventStaff,
  updateEventStaff,
} from '@/lib/api/generated/endpoints/events/events';
import type { StaffDTO } from '@/lib/api/generated/model';
import { AddEventStaffBody } from '@/lib/api/generated/zod/events/events.zod';
import { okData } from '@/lib/api/http';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Etkinlik görevlileri (WEB-010): liste (`listEventStaff`; Go yalnız ad + soyadı baş harfi verir), e-postayla ekleme
 * (`addEventStaff`; adres etkin bir hesabın olmalı, yoksa 404 — davet sonra), rol değişikliği (okutma ↔ yönetim) ve
 * çıkarma. Görevli taslak ve yayımlanmış etkinlikte yönetilir (Go). Görevlilik üyelik değildir; kapsamı bu etkinlik.
 */
const ROLES = AddEventStaffBody.shape.role.options;
const addSchema = z.object({
  email: filled(AddEventStaffBody.shape.email),
  role: AddEventStaffBody.shape.role,
});

export function StaffManager({ eventId, staff }: { eventId: string; staff: readonly StaffDTO[] }) {
  const t = useTranslations('eventsManage.staff');
  const router = useRouter();
  const refresh = () => router.refresh();
  return (
    <>
      <section aria-labelledby="staff-list-title">
        <h2 id="staff-list-title">{t('listTitle')}</h2>
        {staff.length === 0 ? <EmptyState title={t('empty')} /> : null}
        <CardList>
          {staff.map((s) => {
            const name = `${s.first_name} ${s.last_name}`;
            const other = s.role === 'manager' ? 'scanner' : 'manager';
            return (
              <CardListItem key={s.user_id}>
                <p>
                  {name} · {t(`roles.${s.role}`)}
                </p>
                <ActionButton
                  run={async () =>
                    okData(await updateEventStaff(eventId, s.user_id, { role: other }))
                  }
                  onDone={refresh}
                >
                  {t('makeRole', { role: t(`roles.${other}`) })}
                </ActionButton>{' '}
                <ActionButton
                  run={async () => okData(await removeEventStaff(eventId, s.user_id))}
                  confirm={t('removeConfirm', { name })}
                  onDone={refresh}
                >
                  {t('remove')}
                </ActionButton>
              </CardListItem>
            );
          })}
        </CardList>
      </section>
      <AddStaffForm eventId={eventId} />
    </>
  );
}

function AddStaffForm({ eventId }: { eventId: string }) {
  const t = useTranslations('eventsManage.staff');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const [added, setAdded] = useState(false);
  const form = useApiForm(addSchema, { email: '', role: 'scanner' });
  return (
    <SectionCard aria-labelledby="staff-add-title">
      <h2 id="staff-add-title">{t('addTitle')}</h2>
      <p>{t('addIntro')}</p>
      <p role="status" className="text-sm font-medium text-success">
        {added ? t('added') : null}
      </p>
      <ApiForm
        id="staff-add"
        form={form}
        labels={{ email: t('email'), role: t('role') }}
        submit={(body) =>
          guard(async () => {
            setAdded(false);
            return okData(
              await addEventStaff(eventId, body, { headers: idempotency.headers(body) }),
            );
          })
        }
        onSuccess={() => {
          idempotency.reset();
          form.reset({ email: '', role: 'scanner' });
          setAdded(true);
          router.refresh();
        }}
      >
        <TextField name="email" type="email" autoComplete="off" spellCheck={false} required />
        <RadioGroup
          name="role"
          options={ROLES.map((value) => ({
            value,
            label: t(`roles.${value}`),
            description: t(`roleDescriptions.${value}`),
          }))}
          required
        />
        <SubmitButton>{t('add')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
