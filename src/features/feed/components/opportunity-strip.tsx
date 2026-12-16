import { getFormatter, getTranslations } from 'next-intl/server';

import { DurumCipi } from '@/features/me/components/site-page';
import { labelOr } from '@/features/public/labels';
import { postPath } from '@/features/public/paths';
import { loadRecommendations } from '@/features/recommendations/server/load';
import { Link } from '@/i18n/navigation';

import { formatCalendarDay } from '../calendar-day';
import { postTitle } from '../seo';

/** Şeritte en çok iki fırsat (prototip). */
const STRIP_LIMIT = 2;

/**
 * "Senin için fırsatlar" (koro-design B10 `koro-firsat-seridi`, öneri; WEB-111): Akış'ın üstünde, `listMyRecommendations`
 * fırsat çağrılarının ilk ikisi, asıl gerekçe rozetiyle (`reasons[0]`, `opportunityReason`). Öneri kapalıysa, Go
 * hata verirse ya da fırsat yoksa şerit çizilmez (akış düşmez).
 */
export async function OpportunityStrip() {
  const view = await loadRecommendations();
  if (!view?.enabled || view.opportunities.length === 0) return null;
  const [t, tr, types, format] = await Promise.all([
    getTranslations('feed'),
    getTranslations('recommendations.reasons'),
    getTranslations('feed.opportunityTypes'),
    getFormatter(),
  ]);
  const items = view.opportunities.slice(0, STRIP_LIMIT);
  return (
    <section aria-labelledby="senin-icin-firsatlar" className="mb-6 rounded-koro-pano bg-muted p-5">
      <h2 id="senin-icin-firsatlar" className="mt-0 mb-4 text-xl leading-7 font-bold">
        {t('forYouTitle')}
      </h2>
      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
        {items.map(({ post, reason }) => {
          const opportunity = post.opportunity;
          const meta = [
            post.author.name,
            opportunity ? labelOr(types, opportunity.type) : undefined,
            opportunity?.deadline
              ? t('deadlineShort', {
                  date: formatCalendarDay(format, opportunity.deadline),
                })
              : undefined,
          ].filter(Boolean);
          return (
            <li key={post.post_id} className="flex flex-col gap-2 rounded-[18px] bg-card p-4">
              <p className="m-0">
                <DurumCipi>{tr(reason)}</DurumCipi>
              </p>
              <h3 className="m-0 text-base leading-6 font-bold">
                <Link
                  href={postPath(post.post_id)}
                  className="text-foreground no-underline hover:underline"
                >
                  {postTitle(post)}
                </Link>
              </h3>
              <p className="m-0 text-sm text-muted-foreground">{meta.join(' · ')}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
