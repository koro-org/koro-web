'use client';

import { useTranslations } from 'next-intl';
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
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import { adminCreateNotice } from '@/lib/api/generated/endpoints/consent/consent';
import { AdminCreateNoticeBody } from '@/lib/api/generated/zod/consent/consent.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

import { needsPurpose } from '../model';

/**
 * Yeni metin taslağı (`adminCreateNotice`; DPO · yeniden doğrulama). Taslak yayımlanana kadar kimseye gösterilmez;
 * başarıda taslağın sayfasına geçilir (yayın orada, ayrı ve açık onaylı adım). Rıza metni tam bir açık rıza amacına
 * bağlıdır (seçenekler `adminListConsentPurposes`'tan); diğer türler amaç taşımaz. Aynı anahtarda aynı sürüm numarası
 * 409 `consent.notice_version_taken`.
 */
const B = AdminCreateNoticeBody.shape;
const KINDS = B.kind.options;
const AUDIENCES = B.audience.options;
const LOCALES = B.locale.options;

export type PurposeChoice = { value: string; label: string };

export function NoticeCreateForm({
  purposes,
  defaultVersion,
  reauth,
}: {
  purposes: readonly PurposeChoice[];
  defaultVersion: string;
  reauth: ReauthKind;
}) {
  const t = useTranslations('admin.privacy.notices');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const form = useApiForm(
    z
      .object({
        kind: B.kind,
        purpose_code: blankAsUndefined(B.purpose_code),
        audience: B.audience,
        locale: B.locale,
        version: B.version,
        title: filled(B.title),
        body_md: filled(B.body_md),
        reauth: reauthSchema(B.reauth, reauth),
      })
      .superRefine((value, ctx) => {
        if (needsPurpose(value.kind) && !value.purpose_code) {
          ctx.addIssue({
            code: 'custom',
            path: ['purpose_code'],
            message: FORM_ERROR_KEYS.required,
          });
        }
      })
      .transform(({ purpose_code, ...rest }) =>
        needsPurpose(rest.kind) ? { ...rest, purpose_code } : rest,
      ),
    {
      audience: 'all',
      locale: 'tr-TR',
      purpose_code: '',
      version: defaultVersion,
      title: '',
      body_md: '',
      reauth: EMPTY_REAUTH,
    },
  );
  const kind = form.watch('kind');
  return (
    <ApiForm
      id="admin-notice-create"
      form={form}
      labels={{
        kind: t('kind'),
        purpose_code: t('purpose'),
        audience: t('audience'),
        locale: t('locale'),
        version: t('version'),
        title: t('titleField'),
        body_md: t('body'),
        ...reauthLabels,
      }}
      submit={(body) =>
        guard(async () =>
          okData(await adminCreateNotice(body, { headers: idempotency.headers(body) })),
        )
      }
      onSuccess={(notice) => {
        idempotency.reset();
        router.push(ADMIN_PATHS.notice(notice.notice_version_id));
      }}
    >
      <RadioGroup
        name="kind"
        options={KINDS.map((value) => ({
          value,
          label: t(`kinds.${value}`),
          description: t(`kindHints.${value}`),
        }))}
        required
      />
      {needsPurpose(kind) ? (
        <SelectField
          name="purpose_code"
          empty={t('choosePurpose')}
          options={purposes}
          hint={t('purposeHint')}
          required
        />
      ) : null}
      <SelectField
        name="audience"
        options={AUDIENCES.map((value) => ({ value, label: t(`audiences.${value}`) }))}
        hint={t('audienceHint')}
        required
      />
      <SelectField
        name="locale"
        options={LOCALES.map((value) => ({ value, label: t(`locales.${value}`) }))}
        required
      />
      <TextField name="version" hint={t('versionHint')} spellCheck={false} required />
      <TextField name="title" required />
      <TextAreaField name="body_md" hint={t('bodyHint')} rows={16} required />
      <ReauthField kind={reauth} />
      <p className="text-sm text-muted-foreground">{t('draftNote')}</p>
      <SubmitButton>{t('createSubmit')}</SubmitButton>
    </ApiForm>
  );
}
