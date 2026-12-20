import { CheckIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { CipBaglanti, chipClassName } from '@/components/koro/cip';
import { compactQuery } from '@/components/koro/filter-query';
import { cn } from '@/lib/utils';

import { SEARCH_PARAM, UNIVERSITY_PARAM } from '../list-filters';
import { CLUBS_PATH, EVENTS_PATH } from '../paths';

/** Aramanın gösterilebileceği bölümler; sıra ekrandaki sıradır. */
const BOLUMLER = [
  { key: 'events', path: EVENTS_PATH },
  { key: 'clubs', path: CLUBS_PATH },
] as const;

export type AramaBolumu = (typeof BOLUMLER)[number]['key'];

/**
 * Aramanın bölüm seçimi (WEB-181, `mobil-kulup-arama`): ana sayfadaki ve üst çubuktaki "Etkinlik ya da kulüp ara"
 * etkinlik listesini açar; kulüp arayan kişi metni yeniden yazmadan "Kulüpler"e geçer. Yalnız arama varken çizilir.
 * Geçiş arama metnini ve üniversite seçimini taşır (öteki süzgeçler bölüme özgüdür: kategori listeleri farklı, tarih
 * kulüpte yok); sayfa imleci düşer. Bulunulan bölüm bağlantı değildir (`aria-current="page"`; süzgeçler korunur).
 * Değerler adresteki kişisel olmayan süzgeçtir (arama metni Go `personalquery` izin listesinde).
 */
export async function AramaKapsami({
  current,
  query,
  universityId,
}: {
  current: AramaBolumu;
  /** Adresteki geçerli arama metni; yoksa bileşen çizilmez. */
  query?: string;
  universityId?: string;
}) {
  if (!query) return null;
  const t = await getTranslations('public.searchScope');
  const carried = compactQuery({ [SEARCH_PARAM]: query, [UNIVERSITY_PARAM]: universityId });
  return (
    <nav
      aria-label={t('label')}
      className="mb-4 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2"
    >
      <p className="m-0 min-w-0 text-[15px] leading-6 break-words text-muted-foreground">
        {t('lead', { query })}
      </p>
      <ul className="m-0 flex list-none flex-wrap gap-2.5 p-0">
        {BOLUMLER.map(({ key, path }) => (
          <li key={key}>
            {key === current ? (
              <span aria-current="page" className={cn(chipClassName, 'cursor-default')}>
                <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
                {t(key)}
              </span>
            ) : (
              <CipBaglanti href={{ pathname: path, query: carried }}>{t(key)}</CipBaglanti>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
