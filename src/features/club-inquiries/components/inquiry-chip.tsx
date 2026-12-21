import { useTranslations } from 'next-intl';

import { DurumCipi } from '@/components/koro/panel/panel-p2';

import { INQUIRY_TONE, type InquirySide, type InquiryStatus } from '../model';

/** Talebin durumu, okuyan tarafın diliyle ("Gönderildi" / "Yeni"). */
export function InquiryChip({ status, side }: { status: InquiryStatus; side: InquirySide }) {
  const t = useTranslations('clubInquiries.statuses');
  return <DurumCipi ton={INQUIRY_TONE[side][status]}>{t(`${side}.${status}`)}</DurumCipi>;
}
