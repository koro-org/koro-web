import { KirpmaKapak } from '@/components/koro/kirpma-kapak';
import { universityPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import type { UniversityCardView } from '../view';

/**
 * Üniversite kartı (koro-design S1 `koro-universite`, B8; WEB-112): üstte dar kırpma kapak bandı (logo alanı
 * sözleşmede yok), açık mavi gövdede kısa ad (büyük, başlık) ve "Tam ad · Şehir". Kartın tamamı bağlantı (ad
 * bağlantısının `::after`'ı), odak halkası kartta.
 */
export function UniversiteKarti({ university }: { university: UniversityCardView }) {
  const meta = [university.shortName ? university.name : undefined, university.city]
    .filter(Boolean)
    .join(' · ');
  return (
    <article
      data-slot="universite-karti"
      className="relative flex h-full min-w-0 flex-col overflow-hidden rounded-koro-kart bg-muted text-foreground has-[[data-card-link]:focus-visible]:outline-3 has-[[data-card-link]:focus-visible]:outline-offset-2 has-[[data-card-link]:focus-visible]:outline-ring"
    >
      <div className="flex h-16 items-center overflow-hidden">
        <KirpmaKapak ratio="bant" decorative seed={university.universityId} className="w-full" />
      </div>
      <div className="flex flex-col gap-1 px-5 pt-4 pb-5">
        <h2 className="my-0 text-[28px] leading-8 font-bold tracking-[-0.025em] break-words">
          <Link
            href={universityPath(university.universityId)}
            data-card-link=""
            className="text-foreground no-underline after:absolute after:inset-0 after:content-[''] hover:underline hover:decoration-[1.5px] focus-visible:outline-none"
          >
            {university.shortName ?? university.name}
          </Link>
        </h2>
        {meta ? <p className="m-0 text-sm text-muted-foreground">{meta}</p> : null}
      </div>
    </article>
  );
}
