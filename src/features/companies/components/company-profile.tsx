import { MapPinIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import type { OrgView } from '@/features/orgs/view';
import { JsonLd } from '@/features/public/components/json-ld';
import { Paragraphs } from '@/features/public/components/paragraphs';

import { companyJsonLd } from '../view';
import { CompanyHeader, companyCity } from './company-header';

/**
 * Şirket sayfası, "Hakkında" sekmesi (koro-design S1 B30 `durum=detay`; WEB-112): `CompanyHeader`, altında
 * "Hakkında" başlığı, tanıtım metni ve şehir satırı. Vergi kimliği gibi alanlar yok (prototip); çalışan sayısı ve web
 * sitesi yalnız yapılandırılmış veride (`companyJsonLd`). Duyurular kendi sekmesinde (`/duyurular`).
 */
export async function CompanyProfile({ org, url }: { org: OrgView; url: string }) {
  const t = await getTranslations('companies');
  const city = companyCity(org);
  return (
    <main id="main">
      <JsonLd data={companyJsonLd(org, url)} />
      <CompanyHeader org={org} tab="about" />
      <section aria-labelledby="company-about" className="max-w-3xl pt-8 pb-14">
        <h2 id="company-about" className="mt-0 mb-5">
          {t('tabs.about')}
        </h2>
        <div className="text-[17px] leading-[26px]">
          <Paragraphs text={org.description} />
        </div>
        {city ? (
          <p className="mt-4 flex items-center gap-2">
            <MapPinIcon aria-hidden="true" className="size-5 shrink-0" />
            {city}
          </p>
        ) : null}
      </section>
    </main>
  );
}
