import 'server-only';

import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { initLocale, type LocaleParams } from '@/i18n/server';

import { CURSOR_PARAM, readCursor } from './paths';
import { publicPageMetadata } from './seo';

/** Liste sayfalarının ortak girdileri: dil + `?sonraki=` imleci. */
export type ListPageProps = LocaleParams & {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function readListPage({ params, searchParams }: ListPageProps) {
  const locale = await initLocale(params);
  const cursor = readCursor((await searchParams)[CURSOR_PARAM]);
  return { locale, cursor };
}

type ListNamespace = 'clubs' | 'events' | 'companies';

/** Liste sayfası metadata'sı; imleçli sayfalar dizine girmez (kanonik = ilk sayfa), bağlantıları izlenir. */
export async function listPageMetadata(
  props: ListPageProps,
  path: string,
  ns: ListNamespace,
): Promise<Metadata> {
  const { locale, cursor } = await readListPage(props);
  const t = await getTranslations({ locale });
  return publicPageMetadata({
    path,
    locale,
    title: t(`${ns}.listTitle`),
    description: t(`${ns}.listDescription`),
    siteName: t('common.appName'),
    indexable: !cursor,
  });
}
