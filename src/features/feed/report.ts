import { z } from 'zod';

import { createContentReport } from '@/lib/api/generated/endpoints/feed/feed';
import { CreateContentReportBody } from '@/lib/api/generated/zod/feed/feed.zod';
import { ReportBodyReason, type ReportBody } from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';

/**
 * Şikâyet (`createContentReport`, WEB-035): hedef gönderi ya da kuruluş. Gerekçe kodları ve açıklama sınırı
 * sözleşmeden (`ReportBodyReason`, Orval'ın Zod şeması); kural kopyası yok. Hedef formda değil, bileşenden gelir.
 */
export const REPORT_REASONS = Object.values(ReportBodyReason);

export type ReportTarget = Pick<ReportBody, 'target_type' | 'target_id'>;

export const reportFormSchema = z.object({
  reason: CreateContentReportBody.shape.reason,
  details: blankAsUndefined(CreateContentReportBody.shape.details),
});

export type ReportFormValues = z.output<typeof reportFormSchema>;

/**
 * Go aynı hedefe okurun açık şikâyeti varsa yenisini açmaz, onu 200 ile döndürür ("zaten şikâyet ettin"); yeni
 * şikâyet 201. Okura şikâyet kimliği gösterilmez.
 */
export type ReportOutcome = 'created' | 'existing';

export async function sendReport(
  target: ReportTarget,
  values: ReportFormValues,
): Promise<ReportOutcome> {
  const body: ReportBody = { ...target, reason: values.reason };
  if (values.details) body.details = values.details;
  const response = await createContentReport(body);
  okData(response);
  return response.status === 200 ? 'existing' : 'created';
}
