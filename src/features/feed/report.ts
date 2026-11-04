import { z } from 'zod';

import { createContentReport } from '@/lib/api/generated/endpoints/feed/feed';
import { CreateContentReportBody } from '@/lib/api/generated/zod/feed/feed.zod';
import {
  ReportBodyReason,
  type ReportBody,
  type ReportReasonBody,
} from '@/lib/api/generated/model';
import { okData } from '@/lib/api/http';
import { blankAsUndefined } from '@/lib/forms/schema';

/**
 * Şikâyet (`createContentReport`, WEB-035): hedef gönderi ya da kuruluş. Gerekçe kodları ve açıklama sınırı
 * sözleşmeden (`ReportBodyReason`, Orval'ın Zod şeması); kural kopyası yok. Hedef formda değil, bileşenden gelir.
 *
 * Konuşma mesajı (BE-162b, WEB-056) aynı kuyruğa girer ama konuşma yolundaki uçla şikâyet edilir (taraf yetkisi
 * konuşmada): gövde aynı (`ReportReasonBody` = gerekçe + açıklama), gönderimi çağıran verir (`MessageReportTarget`).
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

/** Mesaj şikâyeti: gönderimi konuşma yüzeyi yapar (öğrenci ya da şirket yolu, `Idempotency-Key`). */
export type MessageReportTarget = {
  target_type: 'message';
  target_id: string;
  send: (values: ReportFormValues) => Promise<ReportOutcome>;
};

/** Formun gövdesi: boş açıklama gönderilmez. */
export function reportReasonBody(values: ReportFormValues): ReportReasonBody {
  return values.details
    ? { reason: values.reason, details: values.details }
    : { reason: values.reason };
}

/** 2xx dışı yanıt `ApiError` fırlatır; 200 = zaten açık şikâyetin var, 201 = yeni. */
export function reportOutcome(response: { status: number; data: unknown }): ReportOutcome {
  okData(response);
  return response.status === 200 ? 'existing' : 'created';
}

export async function sendReport(
  target: ReportTarget,
  values: ReportFormValues,
): Promise<ReportOutcome> {
  return reportOutcome(await createContentReport({ ...target, ...reportReasonBody(values) }));
}
