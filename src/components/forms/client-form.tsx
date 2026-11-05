'use client';

import { useTranslations } from 'next-intl';
import { type ComponentProps, type ReactNode, useSyncExternalStore } from 'react';

import { buttonVariants } from '@/components/ui/button';

/**
 * JS ile gönderilen formların tek kökü (WEB-051). Bütün istemci formları (`ApiForm` ve onun dışındaki birkaç arama
 * kutusu) bunu kullanır; `<form>` öğesi yalnız burada ve bilinçli GET süzgeçlerinde yazılır (mimari test).
 *
 * Sorun: `<form>`'un yöntemi verilmezse GET'tir ve adresi o anki sayfadır. Sayfa hidrasyonu bitmeden (yavaş ağ, JS
 * kapalı, paket yüklenemedi) düğmeye basılırsa tarayıcı formu kendisi gönderir: `/giris?email=…&password=…` adres
 * çubuğuna, geçmişe ve erişim loglarına düşer. Üç katman:
 * 1. `method="post"`, `action` yok: tarayıcının kendi gönderimi alanları gövdeye koyar, adrese değil; proxy aynı
 *    sayfaya gelen bu POST'u 303 ile GET'e çevirir (`src/proxy.ts`, gövde okunmaz).
 * 2. Gönder düğmesi hidrasyona kadar `disabled` (`ClientSubmitButton`): devre dışı varsayılan düğme tıklamayı da
 *    Enter ile örtük gönderimi de engeller. Düğme, kendi formunun `onSubmit`'i bağlandığı anda açılır.
 * 3. Proxy, hassas adlı sorgu parametresi (`password`, `token`, `email` …) taşıyan sayfa isteğini parametresiz
 *    adrese 303 ile yönlendirir ve geliştirme istek logu bu adresleri yazmaz (`lib/security/sensitive-query.ts`).
 *
 * JS kapalıysa formun başında `<noscript>` notu görünür; formlar Go'ya tarayıcıdan gider (Server Action yok), bu
 * yüzden JS'siz gönderim desteklenmez.
 */
const subscribeNever = () => () => {};

/**
 * Bileşen hidrasyonu bitti mi: sunucu HTML'inde ve hidrasyon çiziminde `false`, hemen ardından `true`; istemcide
 * sonradan kurulan bileşende baştan `true`. Askıdaki (Suspense) bölüm kendi hidrasyonunda açılır.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNever,
    () => true,
    () => false,
  );
}

type ClientFormProps = Omit<ComponentProps<'form'>, 'method' | 'action'>;

export function ClientForm({ children, ...props }: ClientFormProps) {
  const t = useTranslations('forms');
  return (
    <form {...props} method="post">
      <noscript>
        <p className="mb-4 text-sm text-muted-foreground">{t('scriptRequired')}</p>
      </noscript>
      {children}
    </form>
  );
}

/**
 * İstemci formunun gönder düğmesi: hidrasyona kadar `disabled`, sonra meşgul durumu `aria-disabled` (odak kaybolmasın;
 * çift gönderimi form süzer).
 */
export function ClientSubmitButton({
  busy = false,
  describedBy,
  className,
  children,
}: {
  busy?: boolean;
  /** Düğmenin neden kapalı olduğunu söyleyen öğe (ör. 429 beklemesi, WEB-067). */
  describedBy?: string;
  className?: string;
  children: ReactNode;
}) {
  const hydrated = useHydrated();
  return (
    <button
      type="submit"
      disabled={!hydrated}
      aria-disabled={busy || undefined}
      aria-describedby={describedBy}
      className={className ?? buttonVariants({ variant: 'default' })}
    >
      {children}
    </button>
  );
}
