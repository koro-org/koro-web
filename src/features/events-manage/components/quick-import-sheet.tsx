'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useWatch } from 'react-hook-form';

import { ApiForm } from '@/components/forms/api-form';
import { FileField, RadioGroup, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { StepUpProvider, useStepUpGuard } from '@/components/forms/step-up';
import { YalinKart } from '@/components/koro/panel/panel-p2';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { TermsPromptProvider } from '@/features/consent/terms-prompt';
import { UPLOAD_RULES } from '@/features/files/upload';
import { LEGAL_PATHS } from '@/features/legal/paths';
import { Link } from '@/i18n/navigation';
import type { QuickImportDraftDTO, QuickImportResultDTO } from '@/lib/api/generated/model';
import { ApiError } from '@/lib/api/http';
import { type ApiFormReturn, useApiForm } from '@/lib/forms/use-api-form';

import { DEFAULT_EVENT_TIMEZONE, type EventFormSchema } from '../event-form-model';
import { draftFields, POSTER_MB, quickImportSchema, readDrafts } from '../quick-import';

type DraftDates = Pick<QuickImportDraftDTO, 'starts_at' | 'ends_at' | 'all_day'>;

type Props = { orgId: string; warning: string; eventForm: ApiFormReturn<EventFormSchema> };

export function QuickImportSheet({ orgId, eventForm, warning }: Props) {
  const t = useTranslations('eventsManage.quickImport');
  const [imagesOff, setImagesOff] = useState(false);
  const [applied, setApplied] = useState<DraftDates>();
  const { dirtyFields, isSubmitting, isSubmitted } = eventForm.formState;
  const apply = (draft: QuickImportDraftDTO) => {
    const values = draftFields(draft);
    const fields = (Object.keys(values) as (keyof typeof values)[]).filter(
      (key) => !dirtyFields[key],
    );
    // Öneriyi alanın başlangıç değeri yap. Sonraki düzenlemede yalnız kullanıcının
    // değişiklikleri (önerilen metni silmesi dahil) dirtyFields içinde kalır.
    for (const key of fields) {
      eventForm.resetField(key, { defaultValue: values[key] ?? '' });
    }
    if (isSubmitted && fields.length) void eventForm.trigger(fields);
    // datetime-local alanı saatsiz tarih tutamaz. Günleri çekmece kapandıktan sonra da göster.
    setApplied({ starts_at: draft.starts_at, ends_at: draft.ends_at, all_day: draft.all_day });
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="outline" disabled={isSubmitting}>
            {t('title')}
          </Button>
        </SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{t('title')}</SheetTitle>
            <SheetDescription>{t('intro')}</SheetDescription>
          </SheetHeader>
          <SheetBody className="pb-6">
            {/* Ek doğrulama ve koşul kabulü de pencerenin odak alanında kalmalı. */}
            <StepUpProvider>
              <TermsPromptProvider>
                <ImportForm
                  orgId={orgId}
                  onApply={apply}
                  warning={warning}
                  imagesOff={imagesOff}
                  onImagesOff={() => setImagesOff(true)}
                />
              </TermsPromptProvider>
            </StepUpProvider>
          </SheetBody>
        </SheetContent>
      </Sheet>
      {applied ? (
        <p role="status" className="m-0 text-sm">
          {t('applied')}{' '}
          {applied.all_day && applied.starts_at ? (
            <>
              <DraftDateRange draft={applied} /> {t('noTime')}
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}

type Apply = (draft: QuickImportDraftDTO) => void;

function ImportForm({
  orgId,
  onApply,
  warning,
  imagesOff,
  onImagesOff,
}: {
  orgId: string;
  onApply: Apply;
  warning: string;
  imagesOff: boolean;
  onImagesOff: () => void;
}) {
  const t = useTranslations('eventsManage.quickImport');
  const guard = useStepUpGuard();
  const [result, setResult] = useState<QuickImportResultDTO>();
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const form = useApiForm(
    quickImportSchema,
    imagesOff ? { source: 'text', text: '' } : { source: 'poster' },
  );
  const source = useWatch({ control: form.control, name: 'source' });

  if (result) {
    return (
      <div className="flex flex-col gap-4">
        <h3 className="m-0 text-base font-semibold" ref={focusOnMount} tabIndex={-1}>
          {result.drafts.length ? t('choose') : t('empty')}
        </h3>
        {source === 'poster' && !result.images_read ? <Notice>{t('unread')}</Notice> : null}
        {result.drafts.map((draft, index) => (
          <DraftCard key={index} draft={draft} onApply={onApply} />
        ))}
        <SheetClose asChild>
          <Button variant="secondary">{t('manual')}</Button>
        </SheetClose>
      </div>
    );
  }

  return (
    <ApiForm
      id="event-quick-import"
      form={form}
      labels={{ source: t('source'), poster: t('file'), text: t('post') }}
      submit={async (values) => {
        const controller = new AbortController();
        active.current = controller;
        try {
          return await guard(() => readDrafts(orgId, values, controller.signal));
        } catch (error) {
          if (error instanceof ApiError && error.code === 'ingest.quick_import_images_off') {
            form.resetField('poster');
            form.setValue('source', 'text');
            onImagesOff();
          }
          throw error;
        }
      }}
      onSuccess={(data) => setResult(data)}
    >
      {!imagesOff ? (
        <div
          onChange={() => {
            form.clearErrors();
            if (source === 'poster') form.resetField('poster');
          }}
        >
          <RadioGroup
            name="source"
            appearance="satir"
            options={[
              { value: 'poster', label: t('poster') },
              { value: 'text', label: t('text') },
            ]}
          />
        </div>
      ) : null}
      {!imagesOff && source === 'poster' ? (
        <div role="group" aria-describedby="poster-warning" aria-label={t('poster')}>
          <Notice id="poster-warning" variant="warning" className="mb-4">
            {warning}{' '}
            <Link
              href={LEGAL_PATHS.privacy_notice}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline underline-offset-2"
            >
              {t('details')}
            </Link>
          </Notice>
          <FileField
            name="poster"
            required
            accept={UPLOAD_RULES.event_cover.mime_types}
            hint={t('formats', { mb: POSTER_MB })}
          />
        </div>
      ) : (
        <TextAreaField name="text" required rows={6} hint={t('textHint')} />
      )}
      <div className="flex flex-wrap gap-2">
        <SubmitButton>{t('submit')}</SubmitButton>
        <SheetClose asChild>
          <Button variant="secondary">{t('manual')}</Button>
        </SheetClose>
      </div>
    </ApiForm>
  );
}

function DraftDateRange({ draft }: { draft: DraftDates }) {
  const format = useFormatter();
  if (!draft.starts_at) return null;
  const date = (iso: string) =>
    format.dateTime(new Date(iso), {
      timeZone: DEFAULT_EVENT_TIMEZONE,
      dateStyle: 'medium',
      timeStyle: draft.all_day ? undefined : 'short',
    });
  return (
    <span>
      {date(draft.starts_at)}
      {draft.ends_at ? ` – ${date(draft.ends_at)}` : null}
    </span>
  );
}

function DraftCard({ draft, onApply }: { draft: QuickImportDraftDTO; onApply: Apply }) {
  const t = useTranslations('eventsManage.quickImport');
  const events = useTranslations('events');
  return (
    <YalinKart className="text-sm wrap-anywhere *:my-0">
      <h4 className="font-bold">{draft.title}</h4>
      <p>
        {events(`categories.${draft.category}`)} · {events(`formats.${draft.format}`)}
      </p>
      <DraftDateRange draft={draft} />
      {draft.all_day ? <p>{t('noTime')}</p> : null}
      {draft.location_name ? <p>{draft.location_name}</p> : null}
      {draft.summary ? <p>{draft.summary}</p> : null}
      <SheetClose asChild>
        <Button aria-label={t('applyNamed', { title: draft.title })} onClick={() => onApply(draft)}>
          {t('apply')}
        </Button>
      </SheetClose>
    </YalinKart>
  );
}
