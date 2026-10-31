import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';

/**
 * Şirket başvurusunun inceleme bayrakları (BE-165; WEB-054): vergi kimliği sağlamadan geçti mi (`tax_id_valid`), e-posta
 * alan adı doğrulandı mı (`domain_verified`). Değerler Go'nun; web hesaplamaz. Şirket bilgileri düzenlemesi, yönetimin
 * org listesi ve org yönetim sayfası ortak kullanır (sunucu ve istemci bileşeninde çizilebilir). Olumsuz bayrak uyarı
 * tonunda; anlam rozet metnindedir (yalnız renk değil). Bayrak gelmezse (şirket değil / eski yanıt) rozet yok.
 */
export function CompanyReviewBadges({
  taxIdValid,
  domainVerified,
}: {
  taxIdValid?: boolean;
  domainVerified?: boolean;
}) {
  const t = useTranslations('company.review');
  if (taxIdValid === undefined && domainVerified === undefined) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {taxIdValid === undefined ? null : (
        <Badge variant={taxIdValid ? 'success' : 'warning'}>
          {taxIdValid ? t('taxIdValid') : t('taxIdInvalid')}
        </Badge>
      )}
      {domainVerified === undefined ? null : (
        <Badge variant={domainVerified ? 'success' : 'warning'}>
          {domainVerified ? t('domainVerified') : t('domainUnverified')}
        </Badge>
      )}
    </span>
  );
}
