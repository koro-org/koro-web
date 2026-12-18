'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { FileField, SelectField, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { ApiForm } from '@/components/forms/api-form';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { EvidenceFile } from '@/features/files/components/evidence-file';
import { ReplaceEvidence } from '@/features/files/components/replace-evidence';
import { evidenceDisplay } from '@/features/files/evidence';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { useUploadKeeper } from '@/features/files/upload-keeper';
import { useRouter } from '@/i18n/navigation';
import {
  adminCorrectLegalPartyOwnership,
  adminDownloadLegalPartyDocument,
  adminReplaceLegalPartyDocumentFile,
  adminUpdateLegalParty,
  adminUploadLegalPartyDocument,
  adminVerifyLegalParty,
  adminVerifyLegalPartyDocument,
} from '@/lib/api/generated/endpoints/parties/parties';
import type { DocumentDTO, FileBody, LegalPartyDTO } from '@/lib/api/generated/model';
import {
  AdminCorrectLegalPartyOwnershipBody,
  AdminUploadLegalPartyDocumentBody,
  AdminVerifyLegalPartyBody,
} from '@/lib/api/generated/zod/parties/parties.zod';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useEtagVersion } from '@/lib/forms/use-etag';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { canHint } from '../../../roles';
import { Eye } from '../../components/eyes';
import { StepAction } from '../../components/step-action';
import { documentCanVerify } from '../../four-eyes';
import { UpdatePartyForm } from './party-forms';

/**
 * Hukuki tarafın yönetimi (03 §5.13; WEB-017; WEB-015'ten devralınan belge doğrulama/indirme): güncelleme (`If-Match`,
 * aynı ETag'i emekliye ayırma da kullanır), doğrulama kararı (doğrulanmış taraf vergi numarası + adres ister; Go),
 * emekliye ayırma (finansal kayıtlar için saklanır; geri alınamaz), belgeler ve 06 H-60 sahiplik düzeltmesi (yalnız
 * pad; geri alınamaz). **Belge dört gözü:** yükleyen doğrulayamaz (Go 403 `authz.four_eyes_violation`): kendi
 * yüklediğin belgenin doğrulama düğmesi yoktur. Belge indirme ≤ 5 dk imzalı adres, yalnız tıklanınca, önbelleksiz.
 * Reddedilmiş belge dosyası (BE-154b): rozet, indirme ve doğrulama yok; yeniden yükleme (`adminReplaceLegalPartyDocumentFile`,
 * yöneticinin kendi `party_document` yüklemesi): yenileyen yükleyici olur, doğrulama sıfırlanır.
 */
const VERIFY = AdminVerifyLegalPartyBody.shape;
const DOC = AdminUploadLegalPartyDocumentBody.shape;
const OWNERSHIP = AdminCorrectLegalPartyOwnershipBody.shape;
const DOC_KINDS = DOC.kind.options;

export function PartyEditor({
  party: p,
  etag,
  me,
  roles,
}: {
  party: LegalPartyDTO;
  etag?: string;
  me: string;
  roles: readonly string[];
}) {
  const t = useTranslations('admin.finance.legalParties');
  const tc = useTranslations('admin.finance.common');
  const router = useRouter();
  const version = useEtagVersion(etag);
  const [notice, setNotice] = useState<string>();
  const done = (message: string) => {
    setNotice(message);
    router.refresh();
  };
  const decided = p.status === 'verified' || p.status === 'rejected';
  return (
    <>
      <p role="status" className="text-sm font-medium text-success">
        {notice}
      </p>
      <SectionCard aria-labelledby="party-verify-title">
        <h2 id="party-verify-title">{t('verify.title')}</h2>
        <p>{t('verify.intro')}</p>
        {p.status === 'inactive' || decided ? <p>{t('verify.decided')}</p> : null}
        {p.status !== 'inactive' && !decided
          ? (['verified', 'rejected'] as const).map((decision) => (
              <StepAction
                key={decision}
                id={`party-${decision}`}
                label={t(`verify.${decision}`)}
                schema={z.object({ note: blankAsUndefined(VERIFY.note) })}
                defaults={{ note: '' }}
                labels={{ note: t('verify.note') }}
                run={async ({ note }, keyFor) => {
                  const body = { decision, ...(note ? { note } : {}) };
                  return okData(
                    await adminVerifyLegalParty(p.party_id, body, { headers: keyFor(body) }),
                  );
                }}
                onDone={() => done(t(`verify.done.${decision}`))}
              >
                <TextAreaField name="note" hint={tc('reasonHint')} rows={2} />
              </StepAction>
            ))
          : null}
      </SectionCard>
      <UpdatePartyForm key={version.generation} party={p} version={version} />
      {p.status !== 'inactive' && p.kind !== 'platform' ? (
        <SectionCard aria-labelledby="party-retire-title">
          <h2 id="party-retire-title">{t('retire.title')}</h2>
          <StepAction
            id="party-retire"
            label={t('retire.action')}
            warning={{ text: t('retire.warning'), ack: tc('ack') }}
            schema={z.object({})}
            defaults={{}}
            labels={{}}
            run={async () =>
              okData(
                await version.send((headers) =>
                  adminUpdateLegalParty(p.party_id, { status: 'inactive' }, { headers }),
                ),
              )
            }
            onDone={() => done(t('retire.done'))}
          />
        </SectionCard>
      ) : null}
      <PartyDocuments partyId={p.party_id} documents={p.documents} me={me} onDone={done} />
      {canHint(roles, 'legalPartyOwnership') && p.status !== 'inactive' && p.tax_no ? (
        <SectionCard aria-labelledby="party-ownership-title">
          <h2 id="party-ownership-title">{t('ownership.title')}</h2>
          <p>{t('ownership.intro')}</p>
          <StepAction
            id="party-ownership"
            label={t('ownership.action')}
            warning={{ text: t('ownership.warning'), ack: tc('ack') }}
            schema={z.object({ reason: OWNERSHIP.reason, evidence: fileSchema('party_document') })}
            defaults={{ reason: '' }}
            labels={{ reason: t('ownership.reason'), evidence: t('ownership.evidence') }}
            run={({ reason, evidence }, keyFor) =>
              uploadAndAttach(evidence, 'party_document', async (fileId) => {
                const body = { reason, evidence_file_id: fileId };
                return okData(
                  await adminCorrectLegalPartyOwnership(p.party_id, body, {
                    headers: keyFor(body),
                  }),
                );
              })
            }
            onDone={() => done(t('ownership.done'))}
          >
            <TextAreaField name="reason" hint={t('ownership.reasonHint')} rows={3} required />
            <FileField
              name="evidence"
              accept={UPLOAD_RULES.party_document.mime_types}
              hint={t('documents.fileHint', { mb: maxMegabytes('party_document') })}
              required
            />
          </StepAction>
        </SectionCard>
      ) : null}
    </>
  );
}

function PartyDocuments({
  partyId,
  documents,
  me,
  onDone,
}: {
  partyId: string;
  documents: readonly DocumentDTO[];
  me: string;
  onDone: (message: string) => void;
}) {
  const t = useTranslations('admin.finance.legalParties.documents');
  const tKind = useTranslations('legalParties.documents.kinds');
  return (
    <section aria-labelledby="party-documents-title">
      <h2 id="party-documents-title">{t('title')}</h2>
      {documents.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {documents.map((d) => (
          <CardListItem key={d.document_id}>
            <article aria-labelledby={`document-${d.document_id}`}>
              <h3 id={`document-${d.document_id}`}>{tKind(d.kind)}</h3>
              <DescriptionList>
                <Eye label={t('uploaded')} by={d.uploaded_by} at={d.uploaded_at} me={me} />
                <Eye label={t('verified')} by={d.verified_by} at={d.verified_at} me={me} />
              </DescriptionList>
              {!d.verified_at && d.uploaded_by === me ? <p>{t('ownUpload')}</p> : null}
              <EvidenceFile
                purpose="party_document"
                state={d.file_state}
                download={
                  <ActionButton
                    run={() =>
                      openSignedDownload(() =>
                        adminDownloadLegalPartyDocument(d.document_id, NO_STORE),
                      )
                    }
                  >
                    {t('download')}
                  </ActionButton>
                }
                replace={
                  <ReplaceEvidence
                    id={`document-${d.document_id}-replace`}
                    target={{ purpose: 'party_document' }}
                    send={async (fileId, keyFor) => {
                      const body: FileBody = { file_id: fileId };
                      return okData(
                        await adminReplaceLegalPartyDocumentFile(d.document_id, body, {
                          headers: keyFor(body),
                        }),
                      );
                    }}
                  />
                }
              />
              {documentCanVerify(d, me) && evidenceDisplay(d.file_state) === 'download' ? (
                <ActionButton
                  confirm={t('verifyQuestion')}
                  run={async () => okData(await adminVerifyLegalPartyDocument(d.document_id))}
                  onDone={() => onDone(t('verifiedNotice'))}
                >
                  {t('verify')}
                </ActionButton>
              ) : null}
            </article>
          </CardListItem>
        ))}
      </CardList>
      <DocumentUpload partyId={partyId} onDone={() => onDone(t('uploadedNotice'))} />
    </section>
  );
}

const uploadSchema = z.object({ kind: DOC.kind, file: fileSchema('party_document') });

/**
 * Yönetimin belge eklemesi (org yüzeyinin erişmediği taraflar: alacaklısı açılmamış vakıf, Koro'nun tarafı). Yanıtı
 * kaybolan yükleme aynı dosya ve aynı `Idempotency-Key` ile yinelenir (WEB-137): belge ikinci kez eklenmez.
 */
function DocumentUpload({ partyId, onDone }: { partyId: string; onDone: () => void }) {
  const t = useTranslations('admin.finance.legalParties.documents');
  const tKind = useTranslations('legalParties.documents.kinds');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const uploads = useUploadKeeper();
  const form = useApiForm(uploadSchema, { kind: 'tax_certificate' });
  return (
    <SectionCard aria-labelledby="party-document-upload-title">
      <h3 id="party-document-upload-title">{t('uploadTitle')}</h3>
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
                  await adminUploadLegalPartyDocument(partyId, body, {
                    headers: idempotency.headers(body),
                  }),
                );
              },
              { keeper: uploads.begin(values.kind, [values.file]) },
            ),
          )
        }
        onSuccess={() => {
          idempotency.reset();
          form.reset({ kind: 'tax_certificate' });
          onDone();
        }}
      >
        <SelectField
          name="kind"
          options={DOC_KINDS.map((value) => ({ value, label: tKind(value) }))}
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
