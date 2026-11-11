import { useFormatter, useTranslations } from 'next-intl';

import { Notice } from '@/components/ui/notice';

import type { CompanyTaxIdState } from '../tax-id-status';

/**
 * Şirket panelinin vergi kimliği bandı (BE-206, BE-208; WEB-091): org çerçevesinde (`OrgShell`) her sayfada, durum
 * uyarısının yerinde. İncelemede bilgi tonu (şirket açık kalır), retta uyarı tonu + yönetimin gerekçesi (Go'nun metni,
 * düz metin; `dir="auto"`) + ne yapılacağı. Sunucu ve istemci bileşeninde çizilebilir.
 */
export function CompanyTaxIdNotice({ state }: { state: CompanyTaxIdState }) {
  const t = useTranslations('company.taxIdStatus');
  const format = useFormatter();
  if (state.kind === 'review') {
    return (
      <Notice role="status">
        {t('review', {
          date: format.dateTime(new Date(state.since), { dateStyle: 'medium' }),
        })}
      </Notice>
    );
  }
  return (
    <Notice variant="warning" role="status" className="flex flex-col gap-2">
      <p>{t('rejected')}</p>
      {state.reason ? <p dir="auto">{t('reason', { reason: state.reason })}</p> : null}
      <p>{t('next')}</p>
    </Notice>
  );
}
