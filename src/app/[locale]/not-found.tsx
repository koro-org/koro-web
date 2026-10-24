import { getTranslations } from 'next-intl/server';

export default async function NotFound() {
  const t = await getTranslations('pages');
  return (
    <main id="main">
      <h1>{t('notFound')}</h1>
    </main>
  );
}
