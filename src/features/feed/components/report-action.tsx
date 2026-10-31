'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { focusOnMount } from '@/components/forms/focus';
import { buttonVariants } from '@/components/ui/button';
import { ProblemAudienceProvider } from '@/lib/api/problem-audience';
import { useApiForm } from '@/lib/forms/use-api-form';

import {
  REPORT_REASONS,
  type ReportOutcome,
  type ReportTarget,
  reportFormSchema,
  sendReport,
} from '../report';

/**
 * "Şikâyet et" (WEB-035; 03: oturumlu her okur, anonim okur giriş bağlantısı görür). Düğme yerinde küçük bir form
 * açar: gerekçe (sözleşmenin kodları) + isteğe bağlı açıklama; şikâyet edilen kuruluşun şikâyet edeni öğrenmediği
 * formda yazılır. Sonuç yerinde duyurulur (yeni şikâyet / zaten açık şikâyetin var). Hata metinleri okur dilinden
 * (`readerErrors.*`: görünmeyen hedef "artık görüntülenemiyor"), yoksa `errors.*`. Gerçek denetim Go'da.
 */
export function ReportAction({ target }: { target: ReportTarget }) {
  const t = useTranslations('feed.report');
  const [open, setOpen] = useState(false);
  const [outcome, setOutcome] = useState<ReportOutcome>();
  const returnFocus = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const label = t(target.target_type === 'org' ? 'openOrg' : 'openPost');

  useEffect(() => {
    if (!open && returnFocus.current) {
      returnFocus.current = false;
      button.current?.focus();
    }
  }, [open]);

  if (outcome) {
    return (
      <p
        role="status"
        tabIndex={-1}
        ref={focusOnMount}
        className="text-sm font-medium text-success"
      >
        {t(outcome === 'existing' ? 'existing' : 'created')}
      </p>
    );
  }
  if (!open) {
    return (
      <button
        type="button"
        ref={button}
        onClick={() => setOpen(true)}
        className={buttonVariants({ variant: 'ghost' })}
      >
        {label}
      </button>
    );
  }
  return (
    <ProblemAudienceProvider audience="reader">
      <ReportForm
        target={target}
        title={label}
        onDone={setOutcome}
        onCancel={() => {
          returnFocus.current = true;
          setOpen(false);
        }}
      />
    </ProblemAudienceProvider>
  );
}

function ReportForm({
  target,
  title,
  onDone,
  onCancel,
}: {
  target: ReportTarget;
  title: string;
  onDone: (outcome: ReportOutcome) => void;
  onCancel: () => void;
}) {
  const t = useTranslations('feed.report');
  const actions = useTranslations('appShell.actions');
  const id = `report-${target.target_type}-${target.target_id}`;
  const titleId = useId();
  const form = useApiForm(reportFormSchema, { reason: undefined, details: '' });
  return (
    <div role="group" aria-labelledby={titleId} className="w-full rounded-lg border bg-card p-4">
      <p id={titleId} tabIndex={-1} ref={focusOnMount} className="font-medium">
        {title}
      </p>
      <p className="text-sm text-muted-foreground">
        {t(target.target_type === 'org' ? 'anonymityOrg' : 'anonymityPost')}
      </p>
      <ApiForm
        id={id}
        form={form}
        labels={{ reason: t('reason'), details: t('details') }}
        submit={(values) => sendReport(target, values)}
        onSuccess={(outcome) => onDone(outcome)}
      >
        <RadioGroup
          name="reason"
          required
          options={REPORT_REASONS.map((reason) => ({
            value: reason,
            label: t(`reasons.${reason}`),
          }))}
        />
        <TextAreaField name="details" hint={t('detailsHint')} rows={4} />
        <div className="flex flex-wrap gap-2">
          <SubmitButton>{t('submit')}</SubmitButton>
          <button
            type="button"
            onClick={onCancel}
            className={buttonVariants({ variant: 'outline' })}
          >
            {actions('cancel')}
          </button>
        </div>
      </ApiForm>
    </div>
  );
}
