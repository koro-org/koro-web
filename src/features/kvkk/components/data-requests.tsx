'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { BosDurum } from '@/components/koro/bos-durum';
import { buttonVariants } from '@/components/ui/button';
import { DescriptionList } from '@/components/ui/description-list';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { Link, useRouter } from '@/i18n/navigation';
import {
  downloadMyDataExport,
  listMyDataRequests,
  useCancelMyDataRequest,
  useCreateMyDataRequest,
} from '@/lib/api/generated/endpoints/kvkk/kvkk';
import type { DsrSelfDTO, DsrSelfList } from '@/lib/api/generated/model';
import { CreateMyDataRequestBody } from '@/lib/api/generated/zod/kvkk/kvkk.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { ApiError, okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { blankAsUndefined } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { KoroDurum } from '@/features/me/components/site-page';
import { zodIssueKey } from '@/lib/forms/zod-messages';
import { dataRequestPath } from '@/lib/routes';

/**
 * KVKK md. 11 başvuruları (`createMyDataRequest`; yanıt süresi 30 gün, `due_at`). Her türden aynı anda tek açık
 * başvuru (Go: 409 `kvkk.duplicate_request`). Silme (hesabı kapatma) başvurusu yeniden kimlik doğrulama ister
 * (kanıt formda baştan istenir); Go başka bir tür için de kanıt isterse (403 `identity.reauth_required`) alan
 * açılır. Geri çekme yalnız "alındı"/"kimlik denetimi" aşamasında (sözleşme; karar Go'nun: `kvkk.invalid_state`).
 * Dışa aktarma dosyası: 5 dk geçerli imzalı adres, istek anında; hazır değilse 404 `kvkk.export_not_ready`,
 * yanıttan 7 gün sonra 410 `kvkk.export_expired`.
 */
const TYPES = CreateMyDataRequestBody.shape.type.options;
type DsrType = (typeof TYPES)[number];
const REAUTH_TYPES: readonly DsrType[] = ['erasure'];
export const CANCELLABLE: readonly DsrSelfDTO['status'][] = ['received', 'identity_check'];

const needsProofFor = (type: DsrType, askProof: boolean) => askProof || REAUTH_TYPES.includes(type);

/**
 * Başvuru formu şeması: kanıt yalnız gerektiğinde doğrulanır ve gövdeye girer (görünmeyen kanıt alanı formu
 * durdurmaz). Kanıtın kendi kuralları ucun sözleşme şemasından (`reauthSchema`).
 */
export function dataRequestSchema(kind: ReauthKind, askProof: boolean) {
  const proof = reauthSchema(CreateMyDataRequestBody.shape.reauth, kind);
  return z
    .object({
      type: CreateMyDataRequestBody.shape.type,
      details: blankAsUndefined(CreateMyDataRequestBody.shape.details),
      reauth: z.object({ password: z.string(), totp_code: z.string() }),
    })
    .transform(({ reauth, ...rest }, ctx) => {
      if (!needsProofFor(rest.type, askProof)) return rest;
      const parsed = proof.safeParse(reauth, { error: zodIssueKey });
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          ctx.addIssue({ code: 'custom', message: issue.message, path: ['reauth', ...issue.path] });
        }
        return z.NEVER;
      }
      return { ...rest, reauth: parsed.data };
    });
}

export function DataRequestForm({
  mfaEnabled,
  initialType = 'access',
  onCreated,
}: {
  mfaEnabled: boolean;
  /** Açılışta seçili tür (Hesap › "Hesabımı kapat" → `erasure`; WEB-111). */
  initialType?: DsrType;
  /** Talep alınınca (sheet kapanır, bildirim; WEB-111). */
  onCreated?: () => void;
}) {
  const t = useTranslations('kvkk.requests');
  const router = useRouter();
  const guard = useStepUpGuard();
  const kind = reauthKind(mfaEnabled);
  const reauthLabels = useReauthLabels(kind);
  const [askProof, setAskProof] = useState(false);
  const [created, setCreated] = useState(false);
  const { mutateAsync } = useCreateMyDataRequest();
  const schema = useMemo(() => dataRequestSchema(kind, askProof), [kind, askProof]);
  const form = useApiForm(schema, { type: initialType, details: '', reauth: EMPTY_REAUTH });
  const type = useWatch({ control: form.control, name: 'type' });
  const needsProof = needsProofFor(type, askProof);
  const proofLabels = needsProof ? reauthLabels : {};

  // Sheet içinde çizilir (koro-design B27 "Yeni KVKK talebi"; başlık sheet'in): WEB-111.
  return (
    <>
      <p role="status">{created ? t('created') : null}</p>
      <ApiForm
        id="dsr-new"
        form={form}
        labels={{ type: t('type'), details: t('details'), ...proofLabels }}
        submit={(data) =>
          guard(async () => {
            setCreated(false);
            try {
              return okData(await mutateAsync({ data }));
            } catch (error) {
              if (error instanceof ApiError && error.code === 'identity.reauth_required') {
                setAskProof(true);
              }
              throw error;
            }
          })
        }
        onSuccess={() => {
          form.reset({ type: 'access', details: '', reauth: EMPTY_REAUTH });
          setAskProof(false);
          setCreated(true);
          router.refresh();
          onCreated?.();
        }}
      >
        <RadioGroup
          name="type"
          options={TYPES.map((value) => ({
            value,
            label: t(`types.${value}`),
            description: t(`typeDescriptions.${value}`),
          }))}
          required
        />
        <TextAreaField name="details" hint={t('detailsHint')} />
        {needsProof ? <ReauthField kind={kind} /> : null}
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </>
  );
}

/**
 * KVKK taleplerim (koro-design B27 "KVKK taleplerim", WEB-111): satırda tür, duruma göre tarih (tamamlandıysa
 * tamamlanma, açıksa yasal son gün), durum rozeti ve "Ayrıntı" (talep sayfası: geri çekme, dosya indirme orada).
 */
export function DataRequestList({ first }: { first: DsrSelfList }) {
  const t = useTranslations('kvkk.requests');
  const format = useFormatter();
  const pages = useCursorPages<DsrSelfDTO>(first, (cursor) => listMyDataRequests({ cursor }));
  const day = (value: string) =>
    format.dateTime(new Date(value), { day: 'numeric', month: 'long' });
  if (pages.items.length === 0) {
    return <BosDurum kind="start" title={t('empty')} />;
  }
  return (
    <section
      aria-labelledby="dsr-list-title"
      className="flex flex-col gap-2 rounded-koro-kart bg-card p-5 ring-[1.5px] ring-border ring-inset"
    >
      <h2 id="dsr-list-title" className="my-0 text-[22px] leading-7 font-bold tracking-[-0.015em]">
        {t('listTitle')}
      </h2>
      <ul className="m-0 list-none p-0">
        {pages.items.map((dsr) => {
          const done = dsr.status === 'completed';
          const open = !['completed', 'rejected', 'cancelled'].includes(dsr.status);
          return (
            <li
              key={dsr.dsr_id}
              className="flex flex-wrap items-center justify-between gap-3 border-b py-3 last:border-b-0"
            >
              <span className="flex min-w-0 flex-col">
                <strong>{t(`types.${dsr.type}`)}</strong>
                <span className="text-sm text-muted-foreground">
                  {open
                    ? t('dueOn', { date: day(dsr.due_at) })
                    : t('receivedOn', { date: day(dsr.received_at) })}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <KoroDurum tur={done ? 'kayitli' : open ? 'bekleme' : 'dolu'}>
                  {t(`statuses.${dsr.status}`)}
                </KoroDurum>
                <Link
                  href={dataRequestPath(dsr.dsr_id)}
                  className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                >
                  {t('detailLink')}
                  <span className="sr-only">: {t(`types.${dsr.type}`)}</span>
                </Link>
              </span>
            </li>
          );
        })}
      </ul>
      <LoadMore pages={pages} />
    </section>
  );
}

export function DataRequestSummary({ dsr }: { dsr: DsrSelfDTO }) {
  const t = useTranslations('kvkk.requests');
  const format = useFormatter();
  const date = (value: string) => (
    <time dateTime={value}>{format.dateTime(new Date(value), { dateStyle: 'medium' })}</time>
  );
  return (
    <DescriptionList>
      <dt>{t('type')}</dt>
      <dd>{t(`types.${dsr.type}`)}</dd>
      <dt>{t('status')}</dt>
      <dd>{t(`statuses.${dsr.status}`)}</dd>
      <dt>{t('receivedAt')}</dt>
      <dd>{date(dsr.received_at)}</dd>
      <dt>{t('dueAt')}</dt>
      <dd>{date(dsr.due_at)}</dd>
    </DescriptionList>
  );
}

export function DataRequestActions({ dsr }: { dsr: DsrSelfDTO }) {
  const t = useTranslations('kvkk.requests');
  const router = useRouter();
  const { mutateAsync: cancel } = useCancelMyDataRequest();
  const cancellable = CANCELLABLE.includes(dsr.status);
  const downloadable = dsr.type === 'export' && dsr.status === 'completed';
  if (!cancellable && !downloadable) return null;
  return (
    <p>
      {cancellable ? (
        <ActionButton
          run={async () => okData(await cancel({ dsrId: dsr.dsr_id }))}
          onDone={() => router.refresh()}
          confirm={t('cancelConfirm')}
        >
          {t('cancel')}
        </ActionButton>
      ) : null}
      {downloadable ? (
        <ActionButton
          run={() => openSignedDownload(() => downloadMyDataExport(dsr.dsr_id, NO_STORE))}
        >
          {t('download')}
        </ActionButton>
      ) : null}
    </p>
  );
}
