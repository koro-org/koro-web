import { getFormatter, getTranslations } from 'next-intl/server';

import { SectionCard } from '@/components/ui/card';
import { DescriptionList } from '@/components/ui/description-list';
import type { AvailabilityDTO } from '@/lib/api/generated/model';

/**
 * Şu an kullanılabilir haklar (`listOrgEntitlements.available`; WEB-013): kota özelliklerinde kalan birim
 * (`remaining`), keşif erişiminde bitiş (`access_until`). Sayılar Go'nundur; istemci toplamaz.
 */
export async function EntitlementAvailability({
  available,
  only,
}: {
  available: readonly AvailabilityDTO[];
  /** Yalnız bu özellik(ler) (ör. keşif sayfası: keşif erişimi + iletişim talebi). */
  only?: readonly AvailabilityDTO['feature'][];
}) {
  const [t, format] = await Promise.all([getTranslations('entitlements'), getFormatter()]);
  const items = only ? available.filter((a) => only.includes(a.feature)) : available;
  const features = only ?? [...new Set(available.map((a) => a.feature))];
  return (
    <SectionCard aria-labelledby="entitlement-availability-title">
      <h2 id="entitlement-availability-title">{t('availableTitle')}</h2>
      <DescriptionList>
        {features.map((feature) => {
          const item = items.find((a) => a.feature === feature);
          return (
            <div key={feature}>
              <dt>{t(`features.${feature}`)}</dt>
              <dd>
                {item?.access_until
                  ? t('accessUntil', {
                      date: format.dateTime(new Date(item.access_until), { dateStyle: 'long' }),
                    })
                  : item?.remaining !== undefined
                    ? t('remaining', { count: item.remaining })
                    : t('none')}
              </dd>
            </div>
          );
        })}
      </DescriptionList>
      {features.length === 0 ? <p>{t('noneAvailable')}</p> : null}
    </SectionCard>
  );
}
