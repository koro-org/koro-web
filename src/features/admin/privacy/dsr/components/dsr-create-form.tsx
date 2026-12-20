'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import {
  RadioGroup,
  SelectField,
  SubmitButton,
  TextAreaField,
  TextField,
} from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { useRouter } from '@/i18n/navigation';
import { adminCreateDataRequest } from '@/lib/api/generated/endpoints/kvkk/kvkk';
import { AdminCreateDataRequestBody } from '@/lib/api/generated/zod/kvkk/kvkk.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { ApplicantPicker } from './applicant-picker';

/**
 * Posta, KEP, e-posta ya da elden gelen başvurunun kaydı (`adminCreateDataRequest`; 03 §5.22 `kvkk.dsr.create_admin`:
 * yalnız DPO). Başvuranın hesabı varsa kullanıcı kimliği, yoksa e-postası (ve adı) girilir (Go biri olmadan 422).
 * Kişi bilgisi yalnız bu formun belleğinde ve isteğin gövdesinde; başarıda başvurunun ayrıntı sayfasına (yalnız kimlik
 * yolda) geçilir. Süre (30 gün) Go'da başvurunun alındığı andan işler; kimlik doğrulaması ayrıntı sayfasında kaydedilir.
 *
 * Hesap seçimi (WEB-180): kullanıcı arama ipucu olan görevli (`canSearch` = `canHint(roles, 'userSearch')`; 03 §5.1
 * `identity.user.search`: destek, DPO, platform yöneticisi) hesabı formdan ayrılmadan arayıp seçer (`ApplicantPicker`).
 * İpucu olmayanda eski kimlik alanı kalır. Yetki her istekte Go'da. Başvuran türü değişince öteki seçeneğin kişi
 * bilgisi silinir: "Koro hesabı yok" seçilince seçilen hesap ve kimlik alanı, "Koro hesabı var" seçilince elle
 * yazılan ad ve e-posta. Gönderilmeyecek kişi bilgisi formun belleğinde kalmaz.
 */
const B = AdminCreateDataRequestBody.shape;
const TYPES = B.type.options;
const CHANNELS = B.channel.options;
const APPLICANTS = ['account', 'noAccount'] as const;

/** Aramalı seçimde hesap seçilmeden gönderilirse alanın iletisi (kimlik yazılmaz, seçilir). */
const PICK_REQUIRED = 'admin.privacy.dsr.create.find.required';

function createSchema(accountMissing: string) {
  return z
    .object({
      applicant: z.enum(APPLICANTS),
      type: B.type,
      channel: B.channel,
      user_id: blankAsUndefined(B.user_id),
      requester_name: blankAsUndefined(B.requester_name),
      requester_email: blankAsUndefined(z.email().pipe(B.requester_email.unwrap()).optional()),
      details: blankAsUndefined(B.details),
    })
    .superRefine((value, ctx) => {
      if (value.applicant === 'account') {
        if (!value.user_id)
          ctx.addIssue({ code: 'custom', path: ['user_id'], message: accountMissing });
      } else if (!value.requester_email) {
        ctx.addIssue({
          code: 'custom',
          path: ['requester_email'],
          message: FORM_ERROR_KEYS.required,
        });
      }
    })
    .transform(({ applicant, user_id, requester_name, requester_email, ...rest }) =>
      applicant === 'account' ? { ...rest, user_id } : { ...rest, requester_name, requester_email },
    );
}

const pickSchema = createSchema(PICK_REQUIRED);
const idSchema = createSchema(FORM_ERROR_KEYS.required);

export function DsrCreateForm({ canSearch, selfId }: { canSearch: boolean; selfId: string }) {
  const t = useTranslations('admin.privacy.dsr.create');
  const tTypes = useTranslations('admin.privacy.dsr.types');
  const tChannels = useTranslations('admin.privacy.dsr.channels');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(canSearch ? pickSchema : idSchema, {
    applicant: 'account',
    user_id: '',
    requester_name: '',
    requester_email: '',
    details: '',
  });
  const { control, setValue, clearErrors } = form;
  const applicant = useWatch({ control, name: 'applicant' });
  useEffect(() => {
    if (applicant === 'noAccount') {
      setValue('user_id', '');
      clearErrors('user_id');
    } else {
      setValue('requester_name', '');
      setValue('requester_email', '');
      clearErrors(['requester_name', 'requester_email']);
    }
  }, [applicant, setValue, clearErrors]);
  return (
    <ApiForm
      id="admin-dsr-create"
      form={form}
      labels={{
        type: t('type'),
        channel: t('channel'),
        applicant: t('applicant'),
        user_id: canSearch ? t('account') : t('userId'),
        requester_name: t('requesterName'),
        requester_email: t('requesterEmail'),
        details: t('details'),
      }}
      submit={(body) =>
        guard(async () =>
          okData(await adminCreateDataRequest(body, { headers: idempotency.headers(body) })),
        )
      }
      onSuccess={(dsr) => {
        idempotency.reset();
        router.push(ADMIN_PATHS.dataRequest(dsr.dsr_id));
      }}
    >
      <SelectField
        name="type"
        empty={t('choose')}
        options={TYPES.map((value) => ({ value, label: tTypes(value) }))}
        required
      />
      <SelectField
        name="channel"
        empty={t('choose')}
        options={CHANNELS.map((value) => ({ value, label: tChannels(value) }))}
        required
      />
      <RadioGroup
        name="applicant"
        options={APPLICANTS.map((value) => ({ value, label: t(`applicants.${value}`) }))}
        required
      />
      {applicant === 'account' ? (
        canSearch ? (
          <ApplicantPicker selfId={selfId} />
        ) : (
          <TextField
            name="user_id"
            hint={t('userIdHint')}
            autoComplete="off"
            spellCheck={false}
            required
          />
        )
      ) : (
        <>
          <TextField name="requester_name" autoComplete="off" hint={t('requesterNameHint')} />
          <TextField name="requester_email" type="email" autoComplete="off" required />
        </>
      )}
      <TextAreaField name="details" hint={t('detailsHint')} rows={5} />
      <p className="text-sm text-muted-foreground">{t('deadlineNote')}</p>
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}
