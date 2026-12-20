import { InfoIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { TekrarDene } from '@/components/koro/tekrar-dene';
import { Link } from '@/i18n/navigation';

import type { ImportedScope } from '../agenda-data';

/**
 * Keşif listesinin kaynak kapsamı notu (WEB-181, R-008 E5). Toplanan etkinlikler yalnız üniversite ve tarihle
 * süzülebildiğinden arama, kategori, biçim, şehir ya da kulüp süzgeci varken listede yalnız Koro etkinlikleri vardır:
 * bunu söyler ve uyumsuz süzgeçleri kaldırıp (üniversite ve tarih kalır) duyuruları da gösteren bağlantı verir. Kaynak
 * okunamadıysa "Bazı duyurular yüklenemedi" ve "Tekrar dene" (`router.refresh`). İki kaynak da okunduysa not yok
 * (boş sonuç olağan boş durumdur).
 */
export async function AgendaScope({
  scope,
  showImported,
}: {
  scope: ImportedScope;
  /** `excluded` iken uyumsuz süzgeçleri kaldıran adres. */
  showImported?: { pathname: string; query: Record<string, string> };
}) {
  if (scope === 'included') return null;
  const t = await getTranslations('events.agenda.scope');
  const box = 'mb-6 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 text-[15px] leading-6';
  if (scope === 'failed') {
    return (
      <div role="status" className={box}>
        <InfoIcon aria-hidden="true" className="size-4.5 shrink-0" />
        <p className="m-0 min-w-0">{t('importedFailed')}</p>
        <TekrarDene />
      </div>
    );
  }
  return (
    <div className={box}>
      <InfoIcon aria-hidden="true" className="size-4.5 shrink-0" />
      <p className="m-0 min-w-0">{t('koroOnly')}</p>
      {showImported ? (
        <Link
          href={showImported}
          className="inline-flex min-h-11 items-center font-semibold text-foreground underline underline-offset-[3px] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t('showImported')}
        </Link>
      ) : null}
    </div>
  );
}
