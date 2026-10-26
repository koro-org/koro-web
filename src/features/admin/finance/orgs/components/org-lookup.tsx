'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { useRouter } from '@/i18n/navigation';
import { useApiForm } from '@/lib/forms/use-api-form';
import { ADMIN_PATHS } from '@/lib/routes';

/**
 * Kuruluşun finans sayfasını kimlikle açma (WEB-017). Finans yöneticisinin kuruluş listesi yetkisi yok (03 §5.2);
 * kuruluş kimliği banka hesabı kuyruğundan, hakedişten, ödenebilir kalemlerden ya da platform yöneticisinin kuruluş
 * sayfasından gelir. Kimlik kişisel veri değildir: yol parametresi olur (biçimi sayfa denetler).
 */
const schema = z.object({ org_id: z.uuid() });

export function OrgLookup() {
  const t = useTranslations('admin.finance.orgs.lookup');
  const router = useRouter();
  const form = useApiForm(schema, { org_id: '' });
  return (
    <ApiForm
      id="finance-org-lookup"
      form={form}
      labels={{ org_id: t('orgId') }}
      submit={async ({ org_id }) => org_id}
      onSuccess={(orgId) => router.push(ADMIN_PATHS.finance.org(orgId))}
    >
      <TextField
        name="org_id"
        autoComplete="off"
        spellCheck={false}
        autoCapitalize="off"
        required
      />
      <SubmitButton>{t('submit')}</SubmitButton>
    </ApiForm>
  );
}
