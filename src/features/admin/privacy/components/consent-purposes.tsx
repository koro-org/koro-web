'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import { adminUpdateConsentPurpose } from '@/lib/api/generated/endpoints/consent/consent';
import type { PurposeDTO } from '@/lib/api/generated/model';
import { AdminUpdateConsentPurposeBody } from '@/lib/api/generated/zod/consent/consent.zod';
import { okData } from '@/lib/api/http';
import { dirtyValues } from '@/lib/forms/dirty';
import { useApiForm } from '@/lib/forms/use-api-form';

import { DateTime } from '../../components/date-time';
import { ToggleSection } from '../../components/toggle-section';

/**
 * Rıza amaçları (`adminListConsentPurposes`, `adminUpdateConsentPurpose`; 03 §5.5 `consent.purpose.manage`: DPO ·
 * yeniden doğrulama). Amaç kodu, hukuki dayanak, İYS gereği ve kapsamı Go'nun tohumudur (değişmez); DPO yalnız amacı
 * açar/kapatır ve açıklamasını düzenler. Kapalı amaç kimse için yürürlükte sayılmaz (defter satırları kalır) ve yeni
 * rıza alınmaz; yeniden açılabilir.
 */
export function ConsentPurposes({
  purposes,
  reauth,
  canManage,
}: {
  purposes: readonly PurposeDTO[];
  reauth: ReauthKind;
  canManage: boolean;
}) {
  const t = useTranslations('admin.privacy.purposes');
  const router = useRouter();
  const [notice, setNotice] = useState<string>();
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      {purposes.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {purposes.map((p) => (
          <CardListItem key={p.purpose_code}>
            <article aria-labelledby={`purpose-${p.purpose_code}`}>
              <h2 id={`purpose-${p.purpose_code}`}>
                <code>{p.purpose_code}</code> · {p.active ? t('active') : t('inactive')}
              </h2>
              <p>{p.description_tr}</p>
              <DescriptionList>
                <dt>{t('legalBasis')}</dt>
                <dd>{t(`legalBases.${p.legal_basis}`)}</dd>
                <dt>{t('iys')}</dt>
                <dd>
                  {p.requires_iys
                    ? t('iysRequired', { channel: t(`iysChannels.${p.iys_channel ?? 'email'}`) })
                    : t('iysNotRequired')}
                </dd>
                <dt>{t('scope')}</dt>
                <dd>{t(`scopes.${p.scope_type}`)}</dd>
                <dt>{t('createdAt')}</dt>
                <dd>
                  <DateTime iso={p.created_at} date />
                </dd>
              </DescriptionList>
              {canManage ? (
                <ToggleSection label={t('edit')}>
                  {(close) => (
                    <PurposeForm
                      purpose={p}
                      reauth={reauth}
                      onCancel={close}
                      onDone={() => {
                        setNotice(t('updated', { code: p.purpose_code }));
                        close();
                        router.refresh();
                      }}
                    />
                  )}
                </ToggleSection>
              ) : null}
            </article>
          </CardListItem>
        ))}
      </CardList>
    </>
  );
}

const B = AdminUpdateConsentPurposeBody.shape;

function PurposeForm({
  purpose,
  reauth,
  onCancel,
  onDone,
}: {
  purpose: PurposeDTO;
  reauth: ReauthKind;
  onCancel: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('admin.privacy.purposes');
  const guard = useStepUpGuard();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z.object({
      active: z.boolean(),
      description_tr: B.description_tr.unwrap(),
      reauth: reauthSchema(B.reauth, reauth),
    }),
    { active: purpose.active, description_tr: purpose.description_tr, reauth: EMPTY_REAUTH },
  );
  return (
    <ApiForm
      id={`purpose-edit-${purpose.purpose_code}`}
      form={form}
      labels={{ active: t('isActive'), description_tr: t('description'), ...reauthLabels }}
      submit={(values) =>
        guard(async () => {
          const { reauth: proof, ...rest } = values;
          const body = { ...dirtyValues(rest, form.formState.dirtyFields), reauth: proof };
          return okData(await adminUpdateConsentPurpose(purpose.purpose_code, body));
        })
      }
      onSuccess={onDone}
    >
      <CheckboxField name="active" hint={t('activeHint')} />
      <TextAreaField name="description_tr" hint={t('descriptionHint')} rows={3} />
      <ReauthField kind={reauth} />
      <SubmitButton>{t('save')}</SubmitButton>
      <button type="button" onClick={onCancel} className={buttonVariants({ variant: 'outline' })}>
        {t('cancel')}
      </button>
    </ApiForm>
  );
}
