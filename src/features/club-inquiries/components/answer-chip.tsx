import { useTranslations } from 'next-intl';

import { DurumCipi } from '@/components/koro/panel/panel-p2';
import type { PipelineItemDTO } from '@/lib/api/generated/model';

import { hasAnswer } from '../model';

/**
 * Takip kaydının "Yanıt geldi" rozeti (WEB-203): kaydın kendi verisinden (`PipelineItemDTO.inquiry`), ek istek yok.
 * Yazışma kapalıyken Go alanı vermez, rozet çizilmez.
 */
export function AnswerChip({ inquiry }: { inquiry: PipelineItemDTO['inquiry'] }) {
  const t = useTranslations('clubInquiries.write');
  return inquiry && hasAnswer(inquiry) ? <DurumCipi ton="vurgu">{t('answered')}</DurumCipi> : null;
}
