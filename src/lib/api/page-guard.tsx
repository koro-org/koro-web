import 'server-only';

import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';

import { ArriveWhole } from '@/components/shell/arrive-whole';

import { ApiError } from './server';

/**
 * Oturumlu panel sayfasının okuma kapısı (org panelleri WEB-010, yönetim paneli WEB-015). Erişim kararı Go'dadır;
 * burada yalnız cevabı ekrana çevrilir: 403 → `forbidden(code)` (panelin anlamlı ekranı), 404 → `notFound()`. 401 zaten
 * `fetchMine` içinde girişe yönlenir; diğer hatalar hata sınırına düşer.
 *
 * Kural: bütün okumalar `render` içinde **beklenir**, dönen JSX yalnız sunum yapar (iç bileşen veri çekerse onun hatası
 * buraya ulaşmaz). İçerik tek parça gelir (`ArriveWhole`, WEB-220): JavaScript'siz okurda hiçbir satırı kaybolmaz.
 */
export async function guardPage(
  render: () => Promise<ReactNode>,
  forbidden: (code: string | undefined) => ReactNode,
): Promise<ReactNode> {
  try {
    return <ArriveWhole>{await render()}</ArriveWhole>;
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 403) return forbidden(error.code);
      if (error.status === 404) notFound();
    }
    throw error;
  }
}
