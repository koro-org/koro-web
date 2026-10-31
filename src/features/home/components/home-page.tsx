import { getTranslations } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';
import { type ReactNode, Suspense } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { SectionCard } from '@/components/ui/card';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { ClubCard } from '@/features/clubs/components/club-card';
import { loadClubList } from '@/features/clubs/data';
import { EventCardList } from '@/features/events/components/event-card-list';
import { loadEventList } from '@/features/events/data';
import { PRODUCTS_PATH } from '@/features/products/view';
import { JsonLd } from '@/features/public/components/json-ld';
import { CLUBS_PATH, EVENTS_PATH } from '@/features/public/paths';
import { Link } from '@/i18n/navigation';
import { COMPANY_CREATE_PATH, LOGIN_PATH, REGISTER_PATH } from '@/lib/routes';

/** Ana sayfada gösterilen kart sayısı (etkinlik ve kulüp); tamamı liste sayfalarında. */
export const HOME_LIST_SIZE = 6;

/** Kimler için: rol kartları ve her birinin ilk adımı (SR §3–4). Şirket kaydı oturum ister (proxy girişe yollar). */
const AUDIENCES = [
  { key: 'student', href: REGISTER_PATH },
  { key: 'club', href: CLUBS_PATH },
  { key: 'company', href: COMPANY_CREATE_PATH },
  { key: 'university', href: LOGIN_PATH },
] as const;

const POINTS = ['verified', 'privacy', 'consent'] as const;

/**
 * Ana sayfa (WEB-050): Koro'nun kısa tanımı (Stratejik rapor §1–5; Ürünlerimiz metniyle aynı iddialar), kimler için
 * kartları, yaklaşan public etkinlikler ve kulüpler (WEB-040 önbellek kalıbı: `loadEventList`/`loadClubList`, `sitemap`
 * etiketi), Ürünlerimiz bağlantısı. Kişisel veri ve oturum okunmaz; hesap bağlantıları üst çubukta.
 */
export async function HomePage({ jsonLd }: { jsonLd: object }) {
  const t = await getTranslations('home');
  return (
    <main id="main">
      <section aria-labelledby="home-title" className="mb-10 flex flex-col gap-4 pt-4 sm:pt-8">
        <h1 id="home-title" className="mb-0 max-w-3xl text-3xl sm:text-4xl">
          {t('title')}
        </h1>
        <p className="max-w-2xl text-lg text-muted-foreground">{t('lead')}</p>
        <div className="flex flex-wrap gap-3">
          <Link href={EVENTS_PATH} className={buttonVariants({ size: 'lg' })}>
            {t('cta.events')}
          </Link>
          <Link href={CLUBS_PATH} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            {t('cta.clubs')}
          </Link>
        </div>
        <ul className="mt-2 grid list-none gap-2 p-0 sm:grid-cols-3">
          {POINTS.map((key) => (
            <li key={key} className="rounded-lg border bg-card px-4 py-3 text-sm">
              {t(`points.${key}`)}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="home-audiences" className="mb-10">
        <h2 id="home-audiences">{t('audiences.title')}</h2>
        <CardList columns={2}>
          {AUDIENCES.map(({ key, href }) => (
            <CardListItem key={key}>
              <h3>{t(`audiences.${key}.title`)}</h3>
              <p className="flex-1">{t(`audiences.${key}.body`)}</p>
              <p>
                <Link href={href} className={buttonVariants({ variant: 'outline' })}>
                  {t(`audiences.${key}.cta`)}
                </Link>
              </p>
            </CardListItem>
          ))}
        </CardList>
      </section>

      <Suspense fallback={null}>
        <UpcomingEvents />
      </Suspense>
      <Suspense fallback={null}>
        <Clubs />
      </Suspense>

      <SectionCard aria-labelledby="home-products">
        <h2 id="home-products">{t('products.title')}</h2>
        <p>{t('products.body')}</p>
        <p>
          <Link href={PRODUCTS_PATH} className={buttonVariants({ variant: 'outline' })}>
            {t('products.link')}
          </Link>
        </p>
      </SectionCard>
      <JsonLd data={jsonLd} />
    </main>
  );
}

/**
 * Ana sayfa bölümünün verisi: Go'ya ulaşılamazsa bölüm düşer, sayfa açık kalır (liste sayfaları hata sınırına
 * düşer). Hata "use cache"e girmez (yükleyici fırlatır, burada yakalanır); Next'in iç sinyalleri yeniden fırlar.
 */
async function optional<T>(load: () => Promise<T>): Promise<T | null> {
  try {
    return await load();
  } catch (err) {
    unstable_rethrow(err);
    return null;
  }
}

async function UpcomingEvents() {
  const page = await optional(() => loadEventList(undefined, HOME_LIST_SIZE));
  if (!page) return null;
  const t = await getTranslations('home.events');
  return (
    <HomeSection id="home-events" title={t('title')} more={{ href: EVENTS_PATH, label: t('all') }}>
      {page.items.length === 0 ? (
        <EmptyState title={t('empty')} />
      ) : (
        <EventCardList events={page.items} headingLevel={3} />
      )}
    </HomeSection>
  );
}

async function Clubs() {
  const page = await optional(() => loadClubList(undefined, HOME_LIST_SIZE));
  if (!page || page.items.length === 0) return null;
  const t = await getTranslations('home.clubs');
  return (
    <HomeSection id="home-clubs" title={t('title')} more={{ href: CLUBS_PATH, label: t('all') }}>
      <CardList columns={3}>
        {page.items.map((club) => (
          <ClubCard key={club.slug} club={club} />
        ))}
      </CardList>
    </HomeSection>
  );
}

function HomeSection({
  id,
  title,
  more,
  children,
}: {
  id: string;
  title: string;
  more: { href: string; label: string };
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="mb-10">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={id}>{title}</h2>
        <Link
          href={more.href}
          className="inline-flex min-h-11 items-center text-primary underline-offset-2 hover:underline"
        >
          {more.label}
        </Link>
      </div>
      {children}
    </section>
  );
}
