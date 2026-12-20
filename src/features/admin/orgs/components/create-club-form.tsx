'use client';

import { useTranslations } from 'next-intl';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import {
  CheckboxField,
  RadioGroup,
  SelectField,
  SubmitButton,
  TextField,
} from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { useRouter } from '@/i18n/navigation';
import { adminCreateClub } from '@/lib/api/generated/endpoints/directory/directory';
import { AdminCreateClubBody } from '@/lib/api/generated/zod/directory/directory.zod';
import { okData } from '@/lib/api/http';
import { blankAsUndefined, filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { ADMIN_PATHS } from '@/lib/routes';

/**
 * Kataloğa kulüp ekle (`adminCreateClub`; 03 §5.3 `directory.club.create`, pad): kulübün org'u ve katalog satırı birlikte
 * açılır, yöneticisi yoktur (sahiplenme talebiyle gelir). Hassas işaretli kulüpte konu zorunlu (üyelik gizlenir);
 * inanç/siyaset/kimlik kategorileri hassas bayrağı gerektirir (Go 422). Slug boşsa addan türetilir. Başarıda kulübün
 * yönetim sayfasına gidilir.
 */
const B = AdminCreateClubBody.shape;

const schema = z
  .object({
    university_id: B.university_id,
    name: filled(B.name),
    slug: blankAsUndefined(B.slug),
    category: B.category,
    join_policy: B.join_policy,
    is_sensitive: z.boolean(),
    sensitive_reason: blankAsUndefined(B.sensitive_reason),
  })
  .superRefine((value, ctx) => {
    if (value.is_sensitive && !value.sensitive_reason) {
      ctx.addIssue({ code: 'custom', path: ['sensitive_reason'], message: FORM_ERROR_KEYS.choose });
    }
  });

export function CreateClubForm({
  universities,
}: {
  universities: readonly { value: string; label: string }[];
}) {
  const t = useTranslations('admin.orgs.newClub');
  const tCategories = useTranslations('clubs.categories');
  const tReasons = useTranslations('club.sensitivity.reasons');
  const tPolicy = useTranslations('admin.orgs.newClub.joinPolicies');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(schema, {
    university_id: '',
    name: '',
    slug: '',
    is_sensitive: false,
    sensitive_reason: '',
  });
  const sensitive = useWatch({ control: form.control, name: 'is_sensitive' });
  return (
    <ApiForm
      id="admin-create-club"
      form={form}
      labels={{
        university_id: t('university'),
        name: t('name'),
        slug: t('slug'),
        category: t('category'),
        join_policy: t('joinPolicy'),
        is_sensitive: t('isSensitive'),
        sensitive_reason: t('sensitiveReason'),
      }}
      submit={(values) =>
        guard(async () => {
          const { sensitive_reason, ...rest } = values;
          const body = {
            ...rest,
            ...(values.is_sensitive && sensitive_reason ? { sensitive_reason } : {}),
          };
          return okData(await adminCreateClub(body, { headers: idempotency.headers(body) }));
        })
      }
      onSuccess={(club) => router.push(ADMIN_PATHS.org(club.club_id))}
    >
      <SelectField
        name="university_id"
        empty={t('chooseUniversity')}
        options={universities}
        required
      />
      <TextField name="name" required />
      <TextField name="slug" hint={t('slugHint')} autoCapitalize="off" spellCheck={false} />
      <SelectField
        name="category"
        empty={t('chooseCategory')}
        options={B.category.options.map((value) => ({ value, label: tCategories(value) }))}
        hint={t('categoryHint')}
        required
      />
      <RadioGroup
        name="join_policy"
        options={B.join_policy.options.map((value) => ({ value, label: tPolicy(value) }))}
        required
      />
      <CheckboxField name="is_sensitive" hint={t('isSensitiveHint')} />
      {sensitive ? (
        <SelectField
          required
          name="sensitive_reason"
          empty={t('chooseReason')}
          options={B.sensitive_reason
            .unwrap()
            .options.map((value) => ({ value, label: tReasons(value) }))}
        />
      ) : null}
      <p className="text-sm text-muted-foreground">{t('creationNote')}</p>
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}
