import { getTranslations } from 'next-intl/server';

import { CardListItem } from '@/components/ui/card-list';
import { labelOr } from '@/features/public/labels';
import { universityPath } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';

import type { UniversityCardView } from '../view';

/** Üniversite kartı (`CardList` satırı): ad bağlantısı, kısa ad, şehir ve tür. */
export async function UniversityCard({ university }: { university: UniversityCardView }) {
  const types = await getTranslations('university.overview.types');
  const { shortName, city, type } = university;
  return (
    <CardListItem>
      <div className="flex min-w-0 flex-col">
        <Link
          href={universityPath(university.universityId)}
          className="font-semibold text-primary hover:underline"
        >
          {university.name}
        </Link>
        <span className="text-sm text-muted-foreground">
          {[shortName, city, labelOr(types, type)].filter(Boolean).join(' · ')}
        </span>
      </div>
    </CardListItem>
  );
}
