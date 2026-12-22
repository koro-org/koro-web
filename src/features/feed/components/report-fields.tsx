'use client';

import { useTranslations } from 'next-intl';

import { ApiForm } from '@/components/forms/api-form';
import { RadioGroup, SubmitButton, TextAreaField } from '@/components/forms/fields';
import { useApiForm } from '@/lib/forms/use-api-form';

import {
  type MessageReportTarget,
  REPORT_REASONS,
  reportFormSchema,
  type ReportOutcome,
  type ReportTarget,
  sendReport,
} from '../report';
import { ReportCancel } from './report-cancel';

export type ReportFieldsProps = {
  /** Gönderi/kuruluş (`createContentReport`) ya da konuşma mesajı (BE-162b; gönderimi konuşma yüzeyi yapar). */
  target: ReportTarget | MessageReportTarget;
  onDone: (outcome: ReportOutcome) => void;
  onCancel: () => void;
};

/** Şikâyetin alanları ve gönderimi; form kitaplıklarıyla birlikte açılınca iner (`ReportForm`, WEB-213). */
export function ReportFields({ target, onDone, onCancel }: ReportFieldsProps) {
  const t = useTranslations('feed.report');
  const form = useApiForm(reportFormSchema, { reason: undefined, details: '' });
  return (
    <ApiForm
      id={`report-${target.target_type}-${target.target_id}`}
      form={form}
      labels={{ reason: t('reason'), details: t('details') }}
      submit={(values) =>
        target.target_type === 'message' ? target.send(values) : sendReport(target, values)
      }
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
        <ReportCancel onCancel={onCancel} />
      </div>
    </ApiForm>
  );
}
