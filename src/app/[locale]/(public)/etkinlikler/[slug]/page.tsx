import { Placeholder } from '@/components/placeholder';
import { initLocale } from '@/i18n/server';

type Props = { params: Promise<{ locale: string; slug: string }> };

/** Public, SEO'lu sayfa. Veri: cookie'siz `publicFetch` + "use cache" + cacheTag('event:<slug>'). */
export default async function Page({ params }: Props) {
  await initLocale(params);
  const { slug } = await params;
  return <Placeholder page="events" detail={slug} />;
}
