import { useFormatter, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { Notice } from '@/components/ui/notice';
import { CompanyTaxIdNotice } from '@/features/company/components/company-tax-id-notice';
import { companyTaxIdState } from '@/features/company/tax-id-status';
import type { OrgPublicDTO } from '@/lib/api/generated/model';

/**
 * Kurum panelinin kabuğundaki tek durum bandı (askı, inceleme, kapanış, vergi kimliği); her panel sayfasının üstünde,
 * sayfalar kendi bandını çizmez (koro-design A22). Etkin ve bekleyen işi olmayan kurumda bant yok.
 *
 * Askıda (BE-252, WEB-134) askı metninin altında tarih ve platform ekibinin **kuruma yazdığı** gerekçe
 * (`suspended_at`, `suspension_reason`; Go'nun düz metni). Go ikisini yalnız kurumun düzenleyicisine ve platform
 * yöneticisine gönderir; gelmeyen alanın satırı yok, yalnız askı metni kalır. Vergi kimliği reddiyle askıdaki şirkette
 * gerekçe `company.tax_id_rejection_reason`'dadır: kendi bandı (`CompanyTaxIdNotice`) önce gelir.
 */
export function OrgStatusBand({
  org,
}: {
  org: Pick<OrgPublicDTO, 'status' | 'company' | 'suspended_at' | 'suspension_reason'>;
}) {
  const t = useTranslations('org.shell');
  const taxId = companyTaxIdState(org.status, org.company);
  let content: ReactNode;
  if (taxId) content = <CompanyTaxIdNotice state={taxId} />;
  else if (org.status === 'suspended')
    content = <SuspensionNotice at={org.suspended_at} reason={org.suspension_reason?.trim()} />;
  else if (org.status !== 'active')
    content = (
      <Notice variant="warning" role="status">
        {t(`statuses.${org.status}`)}
      </Notice>
    );
  else return null;
  return (
    <div role="region" aria-label={t('statusLabel')} className="border-b px-4 py-2 lg:px-6">
      {content}
    </div>
  );
}

function SuspensionNotice({ at, reason }: { at?: string; reason?: string }) {
  const t = useTranslations('org.shell');
  const format = useFormatter();
  return (
    <Notice variant="warning" role="status" className="flex flex-col gap-2">
      <p>{t('statuses.suspended')}</p>
      {at ? (
        <p>{t('suspendedAt', { date: format.dateTime(new Date(at), { dateStyle: 'medium' }) })}</p>
      ) : null}
      {reason ? (
        <p dir="auto" className="break-words whitespace-pre-line">
          {t('suspensionReason', { reason })}
        </p>
      ) : null}
    </Notice>
  );
}
