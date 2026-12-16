'use client';

import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { BosDurum } from '@/components/koro/bos-durum';
import { buttonVariants } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';

import { GizliBaslik } from './site-page';

/**
 * Kişisel alan ekranlarının hata hâli (koro-design `hataDurumu`: `koro-bos--hata`, başlık + "Bağlantını denetleyip
 * yeniden dene." + "Tekrar dene"; WEB-111). Segmentin `error.tsx`'i kullanır: ekranın adıyla "… yüklenemedi." der,
 * ayrıntı göstermez. "Tekrar dene" sunucu verisini yeniden ister ve sınırı sıfırlar (`RouteError` ile aynı).
 * `main`: sayfa `main`'i kendisi çiziyorsa (Mesajlar düzeni çizer) `false`.
 */
export function BolumHatasi({
  reset,
  title,
  heading,
  main = true,
}: {
  reset: () => void;
  /** "Bildirimler yüklenemedi." */
  title: string;
  /** Görünmez sayfa başlığı ("Bildirimler"); başlığı düzen çiziyorsa verilmez. */
  heading?: string;
  main?: boolean;
}) {
  const t = useTranslations('errorPages');
  const tm = useTranslations('me.states');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const body = (
    <>
      {heading ? <GizliBaslik>{heading}</GizliBaslik> : null}
      <BosDurum
        kind="error"
        title={title}
        description={tm('errorBody')}
        action={
          <button
            type="button"
            className={buttonVariants({ size: 'sm' })}
            aria-disabled={pending || undefined}
            onClick={() =>
              startTransition(() => {
                router.refresh();
                reset();
              })
            }
          >
            {t('retry')}
          </button>
        }
      />
    </>
  );
  return main ? <main id="main">{body}</main> : body;
}
