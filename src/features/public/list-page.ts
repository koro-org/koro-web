import 'server-only';

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { initLocale, type LocaleParams } from '@/i18n/server';

import { hasFilterParam, type SearchParams } from './list-filters';
import { CURSOR_PARAM, readCursor } from './paths';
import { publicPageMetadata } from './seo';

/** Liste sayfalarının ortak girdileri: dil + `?sonraki=` imleci + süzgeçler. */
export type ListPageProps = LocaleParams & {
  searchParams: Promise<SearchParams>;
};

export async function readListPage({ params, searchParams }: ListPageProps) {
  const locale = await initLocale(params);
  const search = await searchParams;
  return { locale, cursor: readCursor(search[CURSOR_PARAM]), search };
}

type ListNamespace = 'clubs' | 'events' | 'companies';

/**
 * Liste sayfası metadata'sı; imleçli ve süzgeçli sayfalar dizine girmez (kanonik = süzgeçsiz ilk sayfa), bağlantıları
 * izlenir.
 */
export async function listPageMetadata(
  props: ListPageProps,
  path: string,
  ns: ListNamespace,
  filterParams: readonly string[],
): Promise<Metadata> {
  const { locale, cursor, search } = await readListPage(props);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path,
    locale,
    title: t(`${ns}.listTitle`),
    description: t(`${ns}.listDescription`),
    siteName: t('common.appName'),
    indexable: !cursor && !hasFilterParam(search, filterParams),
  });
}
