import { useTranslations } from 'next-intl';

import { DurumCipi } from '@/components/koro/panel/panel-p2';

import { INQUIRY_TONE, type InquirySide, type InquiryState } from '../model';

/** Talebin durumu, okuyan tarafın diliyle ("Gönderildi" / "Yeni"); bitirilmiş yazışma iki tarafta da "Bitti". */
export function InquiryChip({ inquiry, side }: { inquiry: InquiryState; side: InquirySide }) {
  const t = useTranslations('clubInquiries.statuses');
  if (inquiry.ended_at) return <DurumCipi>{t('ended')}</DurumCipi>;
  const { status } = inquiry;
  return <DurumCipi ton={INQUIRY_TONE[side][status]}>{t(`${side}.${status}`)}</DurumCipi>;
}
