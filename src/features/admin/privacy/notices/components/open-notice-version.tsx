'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ApiForm } from '@/components/forms/api-form';
import { SubmitButton, TextField } from '@/components/forms/fields';
import { useRouter } from '@/i18n/navigation';
import { isUuid } from '@/lib/ids';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { ADMIN_PATHS } from '@/lib/routes';

/**
 * Sürüm kimliğiyle metin aç (taslak ya da emekli sürüm): Go taslakları ve geçmiş sürümleri listelemiyor (BE önerisi:
 * `adminListNotices`); taslağın kimliği oluşturunca sayfasının adresindedir. Kimlik kişi verisi değildir, yola girer.
 */
const schema = z.object({
  notice_version_id: z
    .string()
    .trim()
    .toLowerCase()
    .refine(isUuid, { message: FORM_ERROR_KEYS.format }),
});

export function OpenNoticeVersion() {
  const t = useTranslations('admin.privacy.notices.open');
  const router = useRouter();
  const form = useApiForm(schema, { notice_version_id: '' });
  return (
    <section aria-labelledby="admin-notice-open-title">
      <h2 id="admin-notice-open-title">{t('title')}</h2>
      <p>{t('intro')}</p>
      <ApiForm
        id="admin-notice-open"
        form={form}
        labels={{ notice_version_id: t('id') }}
        submit={async (values) => values.notice_version_id}
        onSuccess={(id) => router.push(ADMIN_PATHS.notice(id))}
      >
        <TextField name="notice_version_id" autoComplete="off" spellCheck={false} required />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </section>
  );
}
