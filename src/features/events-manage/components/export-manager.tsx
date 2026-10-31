'use client';

import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { z } from 'zod';

import { ActionButton } from '@/components/actions/action-button';
import { ApiForm } from '@/components/forms/api-form';
import { ChoiceGroup, RadioGroup, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useStepUpGuard } from '@/components/forms/step-up';
import { LoadMore } from '@/components/load-more';
import { Badge, statusBadgeVariant } from '@/components/ui/badge';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { DescriptionList } from '@/components/ui/description-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ORG_PAGE_SIZE } from '@/features/org/list';
import {
  EMPTY_REAUTH,
  ReauthField,
  type ReauthKind,
  reauthSchema,
  useReauthLabels,
} from '@/features/security/reauth';
import { useRouter } from '@/i18n/navigation';
import {
  createEventExport,
  downloadEventExport,
  listEventExports,
} from '@/lib/api/generated/endpoints/events/events';
import type { EventFormDTO, ExportList } from '@/lib/api/generated/model';
import { CreateEventExportBody } from '@/lib/api/generated/zod/events/events.zod';
import { useCursorPages } from '@/lib/api/cursor-pages';
import { okData } from '@/lib/api/http';
import { NO_STORE, openSignedDownload } from '@/lib/download';
import { filled } from '@/lib/forms/schema';
import { useApiForm } from '@/lib/forms/use-api-form';
import { useIdempotencyKeeper } from '@/lib/idempotency';

import { EXPORT_BASE_FIELDS, exportAnswerFields } from '../exports';

/**
 * Kayıt dışa aktarma (WEB-010; 03 §5.6 `events.export.*`, KVKK). Talep: gerekçe (10–500), sütun seçimi (en az bir) ve
 * aynı istekte yeniden doğrulama kanıtı; dosya arka planda üretilir, 7 gün saklanır. İndirme: yalnız talep eden,
 * hazır ve süresi dolmamış dosya; ≤ 5 dk geçerli imzalı adres **yalnız tıklanınca** ham istekle alınır, hiçbir
 * önbelleğe ve URL çubuğuna girmez (`openSignedDownload`); her indirme Go'da sayılır ve denetlenir.
 */
const B = CreateEventExportBody.shape;
const FORMATS = B.format.unwrap().options;

const toArray = (value: unknown) =>
  Array.isArray(value) ? value : typeof value === 'string' ? [value] : [];

export function ExportRequestForm({
  eventId,
  form: eventForm,
  reauth,
}: {
  eventId: string;
  /** Yayımlanmış form (yanıt sütunları); yalnız şema verilir. */
  form: Pick<EventFormDTO, 'schema'> | null;
  reauth: ReauthKind;
}) {
  const t = useTranslations('eventsManage.exports');
  const locale = useLocale();
  const router = useRouter();
  const guard = useStepUpGuard();
  const idempotency = useIdempotencyKeeper();
  const reauthLabels = useReauthLabels(reauth);
  const [queued, setQueued] = useState(false);
  const schema = useMemo(
    () =>
      z.object({
        fields: z.preprocess(toArray, B.fields),
        format: B.format.unwrap(),
        reason: filled(B.reason),
        reauth: reauthSchema(B.reauth, reauth),
      }),
    [reauth],
  );
  const defaults = { fields: [], format: 'xlsx' as const, reason: '', reauth: EMPTY_REAUTH };
  const form = useApiForm(schema, defaults);
  const answerFields = exportAnswerFields(eventForm, locale);
  return (
    <SectionCard aria-labelledby="export-new-title">
      <h2 id="export-new-title">{t('newTitle')}</h2>
      <p>{t('intro')}</p>
      <p role="status" className="text-sm font-medium text-success">
        {queued ? t('queued') : null}
      </p>
      <ApiForm
        id="export-new"
        form={form}
        labels={{ fields: t('fields'), format: t('format'), reason: t('reason'), ...reauthLabels }}
        submit={(body) =>
          guard(async () => {
            setQueued(false);
            return okData(
              await createEventExport(eventId, body, { headers: idempotency.headers(body) }),
            );
          })
        }
        onSuccess={() => {
          idempotency.reset();
          form.reset(defaults);
          setQueued(true);
          router.refresh();
        }}
      >
        <ChoiceGroup
          name="fields"
          hint={t('fieldsHint')}
          options={[
            ...EXPORT_BASE_FIELDS.map((value) => ({ value, label: t(`baseFields.${value}`) })),
            ...answerFields.map((f) => ({
              value: f.value,
              label: t('answerField', { label: f.label }),
            })),
          ]}
        />
        <RadioGroup
          name="format"
          options={FORMATS.map((value) => ({ value, label: t(`formats.${value}`) }))}
          required
        />
        <TextAreaField name="reason" rows={3} hint={t('reasonHint')} required />
        <ReauthField kind={reauth} />
        <SubmitButton>{t('submit')}</SubmitButton>
      </ApiForm>
    </SectionCard>
  );
}

export function ExportListView({
  eventId,
  first,
  userId,
}: {
  eventId: string;
  first: ExportList;
  /** Oturumdaki kullanıcı: indirme düğmesi yalnız kendi talebinde (ipucu; Go yine denetler). */
  userId: string;
}) {
  const t = useTranslations('eventsManage.exports');
  const format = useFormatter();
  const pages = useCursorPages(first, (cursor) =>
    listEventExports(eventId, { limit: ORG_PAGE_SIZE, cursor }),
  );
  const when = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <section aria-labelledby="export-list-title">
      <h2 id="export-list-title">{t('listTitle')}</h2>
      {pages.items.length === 0 ? <EmptyState title={t('empty')} /> : null}
      <CardList>
        {pages.items.map((x) => (
          <CardListItem key={x.export_id}>
            <DescriptionList>
              <dt>{t('requestedAt')}</dt>
              <dd>
                <time dateTime={x.created_at}>{when(x.created_at)}</time>
              </dd>
              <dt>{t('requestedBy')}</dt>
              <dd>{x.requested_by === userId ? t('byYou') : t('byOther')}</dd>
              <dt>{t('status')}</dt>
              <dd>
                <Badge variant={statusBadgeVariant(x.status)}>{t(`statuses.${x.status}`)}</Badge>
              </dd>
              <dt>{t('reason')}</dt>
              <dd>{x.reason}</dd>
              <dt>{t('columns')}</dt>
              <dd>{x.fields.length}</dd>
              {x.row_count !== null ? (
                <>
                  <dt>{t('rows')}</dt>
                  <dd>{x.row_count}</dd>
                </>
              ) : null}
              <dt>{t('downloads')}</dt>
              <dd>{x.download_count}</dd>
              <dt>{t('expiresAt')}</dt>
              <dd>
                <time dateTime={x.expires_at}>{when(x.expires_at)}</time>
              </dd>
            </DescriptionList>
            {x.status === 'ready' && x.requested_by === userId ? (
              <ActionButton
                run={() =>
                  openSignedDownload(() => downloadEventExport(eventId, x.export_id, NO_STORE))
                }
              >
                {t('download')}
              </ActionButton>
            ) : null}
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </section>
  );
}
