'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { FileField, SelectField, SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { useRouter } from '@/i18n/navigation';
import {
  downloadLegalPartyDocument,
  uploadLegalPartyDocument,
} from '@/lib/api/generated/endpoints/parties/parties';
import { UploadLegalPartyDocumentBody } from '@/lib/api/generated/zod/parties/parties.zod';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { useApiForm } from '@/lib/forms/use-api-form';

/**
 * Hukuki taraf belgeleri (WEB-012; 03 §5.13 `parties.document.upload/read` S·k21): vergi levhası, imza sirküleri,
 * vakıf senedi, üniversite protokolü, yetki yazısı. Yükleme `party_document` (org adına); belgeyi **yükleyenden farklı**
 * bir finans/platform yöneticisi doğrular (Go). İndirme ≤ 5 dk imzalı adres, yalnız tıklanınca, önbelleksiz.
 */
export function DocumentDownload({
  orgId,
  partyId,
  documentId,
}: {
  orgId: string;
  partyId: string;
  documentId: string;
}) {
  const t = useTranslations('legalParties.documents');
  return (
    <ActionButton
      run={() =>
        openSignedDownload(() => downloadLegalPartyDocument(orgId, partyId, documentId, NO_STORE))
      }
    >
      {t('download')}
    </ActionButton>
  );
}

const KINDS = UploadLegalPartyDocumentBody.shape.kind.options;

const uploadSchema = z.object({
  kind: UploadLegalPartyDocumentBody.shape.kind,
  file: fileSchema('party_document'),
});

export function DocumentUploadForm({ orgId, partyId }: { orgId: string; partyId: string }) {
  const t = useTranslations('legalParties.documents');
  const router = useRouter();
  const guard = useStepUpGuard();
  const form = useApiForm(uploadSchema, { kind: 'tax_certificate' });
  return (
    <section aria-labelledby="party-document-upload-title">
      <h2 id="party-document-upload-title">{t('uploadTitle')}</h2>
      <p>{t('uploadIntro')}</p>
      <ApiForm
        id="party-document-upload"
        form={form}
        labels={{ kind: t('kind'), file: t('file') }}
        submit={(values) =>
          guard(() =>
            uploadAndAttach(
              values.file,
              'party_document',
              async (fileId) =>
                okData(
                  await uploadLegalPartyDocument(orgId, partyId, {
                    file_id: fileId,
                    kind: values.kind,
                  }),
                ),
              { orgId },
            ),
          )
        }
        onSuccess={() => {
          form.reset({ kind: 'tax_certificate' });
          router.refresh();
        }}
      >
        <SelectField
          name="kind"
          options={KINDS.map((value) => ({ value, label: t(`kinds.${value}`) }))}
          required
        />
        <FileField
          name="file"
          accept={UPLOAD_RULES.party_document.mime_types}
          hint={t('fileHint', { mb: maxMegabytes('party_document') })}
          required
        />
        <SubmitButton>{t('upload')}</SubmitButton>
      </ApiForm>
    </section>
  );
}
