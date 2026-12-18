'use client';

import { useTranslations } from 'next-intl';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { FileField, SelectField, SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { ReplaceEvidence } from '@/features/files/components/replace-evidence';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { useUploadKeeper } from '@/features/files/upload-keeper';
import { useRouter } from '@/i18n/navigation';
import {
  downloadLegalPartyDocument,
  replaceLegalPartyDocumentFile,
  uploadLegalPartyDocument,
} from '@/lib/api/generated/endpoints/parties/parties';
import type { FileBody } from '@/lib/api/generated/model';
import { UploadLegalPartyDocumentBody } from '@/lib/api/generated/zod/parties/parties.zod';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * Hukuki taraf belgeleri (WEB-012; 03 §5.13 `parties.document.upload/read` S·k21): vergi levhası, imza sirküleri,
 * vakıf senedi, üniversite protokolü, yetki yazısı. Yükleme `party_document` (org adına); belgeyi **yükleyenden farklı**
 * bir finans/platform yöneticisi doğrular (Go). İndirme ≤ 5 dk imzalı adres, yalnız tıklanınca, önbelleksiz.
 * Reddedilmiş dosya (BE-154b) `ReplaceDocumentFile` ile org adına yeniden yüklenir (`replaceLegalPartyDocumentFile`):
 * yenileyen yükleyici olur, doğrulama sıfırlanır (finans yeniden doğrular); pasif tarafta Go 409.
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

export function ReplaceDocumentFile({
  orgId,
  partyId,
  documentId,
}: {
  orgId: string;
  partyId: string;
  documentId: string;
}) {
  return (
    <ReplaceEvidence
      id={`document-${documentId}-replace`}
      target={{ purpose: 'party_document', orgId }}
      send={async (fileId, keyFor) => {
        const body: FileBody = { file_id: fileId };
        return okData(
          await replaceLegalPartyDocumentFile(orgId, partyId, documentId, body, {
            headers: keyFor(body),
          }),
        );
      }}
    />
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
  const idempotency = useIdempotencyKeeper();
  const uploads = useUploadKeeper();
  const form = useApiForm(uploadSchema, { kind: 'tax_certificate' });
  return (
    <SectionCard aria-labelledby="party-document-upload-title">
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
              async (fileId) => {
                const body = { file_id: fileId, kind: values.kind };
                return okData(
                  await uploadLegalPartyDocument(orgId, partyId, body, {
                    headers: idempotency.headers(body),
                  }),
                );
              },
              { orgId, keeper: uploads.begin(values.kind, [values.file]) },
            ),
          )
        }
        onSuccess={() => {
          idempotency.reset();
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
    </SectionCard>
  );
}
