'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { useRouter } from '@/i18n/navigation';
import {
  downloadCompanyStudentCv,
  revokeCompanyAccessGrant,
} from '@/lib/api/generated/endpoints/students/students';
import { RevokeCompanyAccessGrantBody } from '@/lib/api/generated/zod/students/students.zod';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';
import { useIdempotencyKeeper } from '@/lib/idempotency';
import { orgPanelPaths } from '@/lib/routes';

/**
 * Öğrenci erişimi eylemleri (WEB-013; BE-046).
 *
 * - `CvDownload`: öğrencinin güncel CV'si; ≤ 5 dk imzalı adres **yalnız tıklanınca** ham istekle ve önbelleksiz alınır
 *   (`openSignedDownload`), adres çubuğuna/geçmişe girmez; her çağrı Go'da denetlenir.
 * - `RevokeAccessForm`: şirket düzey 3 erişimi bırakır (geri alınamaz: öğrenci yeniden izin vermeden profil açılmaz).
 *   Açık onay kutusu zorunlu; gerekçe isteğe bağlı ve öğrenciye gösterilmez. Başarıda listeye dönülür.
 */
export function CvDownload({ orgId, userId }: { orgId: string; userId: string }) {
  const t = useTranslations('companyStudents.actions');
  return (
    <ActionButton
      run={() => openSignedDownload(() => downloadCompanyStudentCv(orgId, userId, NO_STORE))}
    >
      {t('downloadCv')}
    </ActionButton>
  );
}

const schema = z.object({
  reason: blankAsUndefined(RevokeCompanyAccessGrantBody.shape.reason),
  confirm: z.boolean().refine((value) => value, { error: () => FORM_ERROR_KEYS.required }),
});

export function RevokeAccessForm({ orgId, userId }: { orgId: string; userId: string }) {
  const t = useTranslations('companyStudents.actions');
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const form = useApiForm(schema, { reason: '', confirm: false });
  return (
    <SectionCard aria-labelledby="revoke-access-title">
      <h2 id="revoke-access-title">{t('revokeTitle')}</h2>
      <p>{t('revokeIntro')}</p>
      <ApiForm
        id="revoke-access"
        form={form}
        labels={{ reason: t('reason'), confirm: t('confirm') }}
        submit={({ reason }) =>
          guard(async () => {
            const body = reason ? { reason } : {};
            return okData(
              await revokeCompanyAccessGrant(orgId, userId, body, {
                headers: idempotency.headers(body),
              }),
            );
          })
        }
        onSuccess={() => {
          idempotency.reset();
          router.replace(orgPanelPaths('company', orgId).company.students);
        }}
      >
        <TextAreaField name="reason" rows={3} hint={t('reasonHint')} />
        <CheckboxField name="confirm" required />
        <SubmitButton>{t('revoke')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
