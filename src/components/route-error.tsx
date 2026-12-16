'use client';

import { CopyIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';

import { focusOnMount } from '@/components/forms/focus';
import { HataKimligi, HataSayfasi } from '@/components/koro/hata-sayfasi';
import { buttonVariants } from '@/components/ui/button';
import { toast } from '@/components/ui/toast';
import { useRouter } from '@/i18n/navigation';

/**
 * Ortak hata sınırı (koro-design B33 `hata.html` `durum=hata`, WEB-107; `(public)`, `(app)` ve `(org)`/`(admin)`
 * `error.tsx`'i): sunucu okuması (Go 5xx, ağ) ya da çizim hatası. Ayrıntı gösterilmez ve loglanmaz (kişisel veri
 * içerebilir). "İstek kimliği" Next'in sunucu hatası özeti (`error.digest`): sunucu kaydında hatayı bulmak içindir,
 * kişisel veri taşımaz; istemci hatasında özet yoktur, satır çizilmez. "Tekrar dene" sunucu verisini yeniden ister
 * (`router.refresh`) ve sınırı sıfırlar. Oturum düşmüşse (401) sayfalar zaten girişe yönlenir.
 */
export function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const t = useTranslations('errorPages');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const digest = error.digest;
  const copy = async () => {
    if (!digest) return;
    try {
      await navigator.clipboard.writeText(digest);
      toast.success(t('error.copied'));
    } catch {
      toast.error(t('error.copyFailed'));
    }
  };
  return (
    <main id="main">
      <HataSayfasi
        kind="hata"
        title={t('error.title')}
        body={t('error.body')}
        headingRef={focusOnMount}
      >
        {digest ? (
          <HataKimligi
            label={t('error.requestId')}
            value={digest}
            action={
              <button
                type="button"
                aria-label={t('error.copy')}
                className={buttonVariants({
                  variant: 'ghost',
                  size: 'icon',
                  className: 'hover:bg-card',
                })}
                onClick={() => void copy()}
              >
                <CopyIcon aria-hidden="true" />
              </button>
            }
          />
        ) : null}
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
      </HataSayfasi>
    </main>
  );
}
