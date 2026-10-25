import 'server-only';

import { type ListPageProps, readListPage } from '@/features/public/list-page';

/** Öğrenci alanı listelerinin girdileri: dil, `?sonraki=` imleci ve tek değerli süzgeçler (kişisel veri yok). */
export async function readMineList(props: ListPageProps) {
  const { locale, cursor } = await readListPage(props);
  const search = await props.searchParams;
  const flag = (name: string) => {
    const v = search[name];
    return (Array.isArray(v) ? v[0] : v) === '1';
  };
  return { locale, cursor, flag };
}

export const PAGE_SIZE = 25;

/** Süzgeç parametreleri (Türkçe, değer `1`): geçmiş dahil, yalnız okunmamış, takip sekmesi. */
export const PAST_PARAM = 'gecmis';
export const UNREAD_PARAM = 'okunmamis';
export const FOLLOWING_PARAM = 'takip';
