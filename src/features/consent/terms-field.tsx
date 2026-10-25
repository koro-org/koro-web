'use client';

import { CheckboxField } from '@/components/forms/fields';
import type { NoticeDTO } from '@/lib/api/generated/model';

import { NoticeText } from './notice-text';

/**
 * Zorunlu "Kullanım koşullarını okudum, kabul ediyorum" kutusu ve altında metnin kendisi (kayıt formu ve yeniden
 * kabul ekranı). Etiket `ApiForm`'un `labels` haritasından gelir; metin Go'nun gösterdiği sürümdür.
 */
export function TermsField({
  name = 'terms_accepted',
  notice,
}: {
  name?: string;
  notice: NoticeDTO;
}) {
  return <CheckboxField name={name} required description={<NoticeText notice={notice} />} />;
}
