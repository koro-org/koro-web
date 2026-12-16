import { getTranslations } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';
import type { ReactNode } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { IskeletListesi } from '@/components/koro/iskelet';
import { TekrarDene } from '@/components/koro/tekrar-dene';
import { cn } from '@/lib/utils';

/**
 * Herkese açık sayfaların bölüm hâlleri (koro-design S1; WEB-109): yükleniyor = iskelet kart ızgarası (ilk kart canlı
 * üç ses ve "… yükleniyor…"), hata = `BosDurum` hata kutusu + "Tekrar dene". Bölüm `<Suspense>` deliğinde okunur;
 * okuma fırlatırsa bölüm hata kutusuna düşer, sayfa açık kalır.
 */
export async function SectionLoading({
  label,
  count = 4,
  className,
}: {
  /** Canlı kartın metni ("Etkinlikler yükleniyor…"). */
  label: ReactNode;
  count?: number;
  className?: string;
}) {
  const t = await getTranslations('errorPages');
  return (
    <IskeletListesi
      count={count}
      label={label}
      liveLabel={t('loading')}
      className={cn('gap-x-5 gap-y-6 sm:grid-cols-2 lg:grid-cols-4', className)}
    />
  );
}

export async function SectionError({ title, body }: { title?: ReactNode; body?: ReactNode }) {
  const t = await getTranslations('errorPages');
  return (
    <BosDurum
      kind="error"
      title={title ?? t('section.title')}
      description={body}
      action={<TekrarDene />}
    />
  );
}

/** Bölüm okuması: Next'in iç sinyalleri yeniden fırlar, Go hatası `error` olur. */
export async function settleSection<T>(
  load: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    return { ok: true, value: await load() };
  } catch (err) {
    unstable_rethrow(err);
    return { ok: false };
  }
}
