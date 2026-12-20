'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { CheckboxField, FileField, SubmitButton } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { fileSchema, maxMegabytes, UPLOAD_RULES, uploadAndAttach } from '@/features/files/upload';
import { useUploadKeeper } from '@/features/files/upload-keeper';
import { useRouter } from '@/i18n/navigation';
import {
  createMyCv,
  downloadMyCv,
  useDeleteMyCv,
  useSetMyCurrentCv,
} from '@/lib/api/generated/endpoints/students/students';
import type { StudentCVDTO } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

/**
 * CV'ler (en çok 3; ilk CV güncel olur). Güncel CV, 3. düzey erişim verdiğin şirketin indirebildiği CV'dir.
 * Yükleme: imzalı adrese doğrudan (`uploadAndAttach`) → `createMyCv` (yanıtı kaybolan istek yinelenince ikinci CV
 * oluşmaz: aynı yükleme, aynı `Idempotency-Key`; WEB-136). İndirme: 5 dk geçerli imzalı adres istek
 * anında alınır, önbelleğe girmez (`openSignedDownload`); tarama bitmeden 409 `files.not_clean`. Silme kalıcıdır.
 */
const uploadSchema = z.object({ file: fileSchema('cv'), make_current: z.boolean() });

export function CvManager({ cvs }: { cvs: readonly StudentCVDTO[] }) {
  const t = useTranslations('profile.cv');
  const format = useFormatter();
  const router = useRouter();
  const refresh = () => router.refresh();
  const { mutateAsync: remove } = useDeleteMyCv();
  const { mutateAsync: makeCurrent } = useSetMyCurrentCv();

  return (
    <>
      {cvs.length > 0 ? (
        <section aria-labelledby="cv-list-title">
          <h2 id="cv-list-title">{t('listTitle')}</h2>
          <CardList>
            {cvs.map((cv) => (
              <CardListItem key={cv.cv_id}>
                <article aria-labelledby={`cv-${cv.cv_id}`}>
                  <h3 id={`cv-${cv.cv_id}`}>{cv.file_name || t('unnamed')}</h3>
                  <p>
                    {t('uploadedAt')}{' '}
                    <time dateTime={cv.created_at}>
                      {format.dateTime(new Date(cv.created_at), { dateStyle: 'medium' })}
                    </time>
                  </p>
                  {cv.is_current ? <p>{t('current')}</p> : null}
                  <p>
                    {!cv.is_current ? (
                      <ActionButton
                        run={async () => okData(await makeCurrent({ cvId: cv.cv_id }))}
                        onDone={refresh}
                      >
                        {t('makeCurrent')}
                      </ActionButton>
                    ) : null}{' '}
                    <ActionButton
                      run={() => openSignedDownload(() => downloadMyCv(cv.cv_id, NO_STORE))}
                    >
                      {t('download')}
                    </ActionButton>{' '}
                    <ActionButton
                      run={async () => okData(await remove({ cvId: cv.cv_id }))}
                      onDone={refresh}
                      confirm={t('deleteConfirm')}
                    >
                      {t('delete')}
                    </ActionButton>
                  </p>
                </article>
              </CardListItem>
            ))}
          </CardList>
        </section>
      ) : null}
      <CvUpload first={cvs.length === 0} onUploaded={refresh} />
    </>
  );
}

function CvUpload({ first, onUploaded }: { first: boolean; onUploaded: () => void }) {
  const t = useTranslations('profile.cv');
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const uploads = useUploadKeeper();
  const form = useApiForm(uploadSchema, { file: undefined, make_current: false });
  return (
    <SectionCard aria-labelledby="cv-upload-title">
      <h2 id="cv-upload-title">{first ? t('firstUpload') : t('uploadTitle')}</h2>
      {first ? <p>{t('firstSharing')}</p> : null}
      <p>{t('limitHint')}</p>
      <ApiForm
        id="cv-upload"
        form={form}
        labels={{ file: t('file'), make_current: t('makeCurrentField') }}
        submit={({ file, make_current }) => {
          // İlk dosyayı Go kendiliğinden güncel yapar. Gizlenen bir tercihi yeni dosyaya taşıma.
          const makeCurrent = !first && make_current;
          return guard(() =>
            uploadAndAttach(
              file,
              'cv',
              async (fileId) => {
                const body = { file_id: fileId, make_current: makeCurrent };
                return okData(await createMyCv(body, { headers: idempotency.headers(body) }));
              },
              { keeper: uploads.begin(makeCurrent, [file]) },
            ),
          );
        }}
        onSuccess={() => {
          idempotency.reset();
          form.reset({ file: undefined, make_current: false });
          onUploaded();
        }}
      >
        <FileField
          name="file"
          accept={UPLOAD_RULES.cv.mime_types}
          hint={t('fileHint', { mb: maxMegabytes('cv') })}
          required
        />
        {!first ? <CheckboxField name="make_current" /> : null}
        <SubmitButton>{t('upload')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}
