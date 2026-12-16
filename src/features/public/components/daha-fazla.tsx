import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

import { MAX_PAGES, MORE_PARAM } from '../more-pages';
import { CURSOR_PARAM } from '../paths';

/**
 * "Daha fazla göster" (koro-design S1 `koro-daha`; WEB-112): listenin altında ortalı sessiz düğme. Bağlantı sonraki
 * sayfayı listeye ekler (`?sayfa=N+1`, sayfa yukarı kaymaz); sayfa sınırında ya da imleçli açılışta sonraki sayfaya
 * (`?sonraki=`) gider. `query` süzgeçleri taşır.
 */
export async function DahaFazla({
  path,
  query,
  pages,
  nextCursor,
  cursorMode = false,
}: {
  path: string;
  query: Record<string, string>;
  /** Ekranda kaç sayfa var (`readPageCount`). */
  pages: number;
  nextCursor?: string;
  /** Sayfa `?sonraki=` ile açıldı: devamı da imleçle. */
  cursorMode?: boolean;
}) {
  if (!nextCursor) return null;
  const t = await getTranslations('public');
  const byCursor = cursorMode || pages >= MAX_PAGES;
  return (
    <div className="mt-8 flex justify-center">
      <Link
        href={{
          pathname: path,
          query: byCursor
            ? { ...query, [CURSOR_PARAM]: nextCursor }
            : { ...query, [MORE_PARAM]: String(pages + 1) },
        }}
        rel="next"
        scroll={byCursor}
        className={buttonVariants({ variant: 'secondary' })}
      >
        {t('showMore')}
      </Link>
    </div>
  );
}
