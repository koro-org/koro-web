import { ChevronRightIcon } from 'lucide-react';

import { Amblem } from '@/components/koro/kulup-karti';
import { companyPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import type { CompanyCardView } from '../view';

/**
 * Şirket satırı (koro-design S1 `koro-sirket-satiri`, B30; WEB-112): çizgili kart, amblem (logo ya da baş harf), ad,
 * "Sektör · Şehir", sağda ok. Kartın tamamı şirket sayfasına bağlantı; listede eylem yok (prototip). `sector` katalog
 * adıdır (BE-243); kodu katalogda olmayan eski kayıtta yalnız şehir.
 */
export function CompanyRow({ company, sector }: { company: CompanyCardView; sector?: string }) {
  const meta = [sector, company.city].filter(Boolean).join(' · ');
  return (
    <article
      data-slot="sirket-satiri"
      className="relative flex min-h-22 min-w-0 items-center gap-4 rounded-koro-kart bg-card px-5 py-4 text-card-foreground ring-[1.5px] ring-border ring-inset has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring"
    >
      <Amblem
        name={company.name}
        seed={company.orgId}
        logoUrl={company.logoUrl}
        className="border-muted"
      />
      <div className="min-w-0 flex-1">
        <h2 className="my-0 text-lg leading-6 font-bold break-words">
          <Link
            href={companyPath(company.slug)}
            data-card-link=""
            className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline hover:decoration-[1.5px] focus-visible:outline-none"
          >
            {company.name}
          </Link>
        </h2>
        {meta ? <p className="m-0 text-sm text-muted-foreground">{meta}</p> : null}
      </div>
      <ChevronRightIcon aria-hidden="true" className="size-5 shrink-0" />
    </article>
  );
}
