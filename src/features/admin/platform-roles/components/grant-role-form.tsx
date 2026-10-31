'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SelectField, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import { adminGrantPlatformRole } from '@/lib/api/generated/endpoints/identity/identity';
import { AdminGrantPlatformRoleBody } from '@/lib/api/generated/zod/identity/identity.zod';
import { okData } from '@/lib/api/http';
import { useApiForm } from '@/lib/forms/use-api-form';

import { roleNeedsSecondEye } from '../../four-eyes';
import { PLATFORM_ROLES } from '../../roles';

/**
 * Platform rolü ver (`adminGrantPlatformRole`; pad · R · k3). Kişi hesap özetinden gelir (kimlik formda gizli değil,
 * gövdede; URL'de yol olarak zaten var). Ayrıcalıklı rol (platform/finans yöneticisi, talent denetçisi) istek olarak
 * açılır ve başka bir platform yöneticisinin onayını bekler (platform rolleri sayfası); diğerleri hemen yürürlüğe girer
 * ve kişinin oturumları kapanır. Kendine rol veremezsin (Go 403); en çok iki talent denetçisi (409). Gerekçe denetim
 * kaydına girer.
 */
const B = AdminGrantPlatformRoleBody.shape;

export function GrantRoleForm({
  userId,
  reauth,
  current,
}: {
  userId: string;
  reauth: ReauthKind;
  /** Kişinin yürürlükteki rolleri (seçeneklerden düşer; Go yine denetler). */
  current: readonly string[];
}) {
  const t = useTranslations('admin.platformRoles.grant');
  const tRoles = useTranslations('admin.roles');
  const tResults = useTranslations('admin.platformRoles.results');
  const router = useRouter();
  const guard = useStepUpGuard();
  const reauthLabels = useReauthLabels(reauth);
  const [notice, setNotice] = useState<string>();
  const form = useApiForm(
    z.object({ role: B.role, reason: B.reason, reauth: reauthSchema(B.reauth, reauth) }),
    { role: undefined, reason: '', reauth: EMPTY_REAUTH },
  );
  const options = PLATFORM_ROLES.filter((role) => !current.includes(role)).map((role) => ({
    value: role,
    label: roleNeedsSecondEye(role) ? t('twoStep', { role: tRoles(role) }) : tRoles(role),
  }));
  return (
    <SectionCard aria-labelledby="admin-grant-role-title">
      <h2 id="admin-grant-role-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      <ApiForm
        id="admin-grant-role"
        form={form}
        labels={{ role: t('role'), reason: t('reason'), ...reauthLabels }}
        submit={(values) =>
          guard(async () => okData(await adminGrantPlatformRole({ ...values, user_id: userId })))
        }
        onSuccess={(result) => {
          setNotice(tResults(result.status, { role: tRoles(result.role) }));
          form.reset();
          router.refresh();
        }}
      >
        <SelectField name="role" empty={t('choose')} options={options} required />
        <TextAreaField name="reason" hint={t('reasonHint')} rows={3} required />
        <ReauthField kind={reauth} />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
