import {
  BadgeCheckIcon,
  CheckIcon,
  CircleAlertIcon,
  ClockIcon,
  InfoIcon,
  type LucideIcon,
  MailIcon,
} from 'lucide-react';
import type { ReactNode, Ref } from 'react';

import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { cn } from '@/lib/utils';

/**
 * Hesap sayfalarının (koro-design S1 `koro-hesap`; giriş, kayıt, doğrulama, şifre sıfırlama, davet, abonelikten çık;
 * WEB-110) içerik parçaları. Kabuk `SiteAuthShell` (`<main>`, kart, aralıklar). Sunucu ve istemci bileşenlerinde
 * çalışır (kanca yok); `headingRef` yalnız istemciden (adım değişince başlık odak alır, `focusOnMount`).
 */

/** Kimlik kabuğu ve oturumlu hesap istemlerinin ortak kartı. Sayfanın tek `main` öğesini çağıran kurar. */
export function HesapKarti({ children }: { children: ReactNode }) {
  return (
    <div
      data-slot="hesap-kart"
      className="mx-auto flex w-full max-w-(--site-kart-dar) flex-col gap-5 sm:p-8 [&_form]:my-0 [&_form]:flex [&_form]:flex-col [&_form]:gap-6 [&_form_button[type=submit]]:w-full [&_label]:font-semibold [&_input+label]:font-normal [&_fieldset_label]:text-base [&_fieldset_label]:font-normal [&_fieldset_div:has(>input:checked)_label]:font-semibold [&_fieldset]:rounded-none [&_fieldset]:border-0 [&_fieldset]:p-0 [&_legend]:mb-1 [&_legend]:px-0 [&>*]:my-0 [&_form>*]:my-0"
    >
      {children}
    </div>
  );
}

/** Kartın başlığı (`baslik-2`): her görünür durumda tek `h1`. */
export function HesapBaslik({
  children,
  headingRef,
  id,
}: {
  children: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  id?: string;
}) {
  return (
    <h1
      id={id}
      ref={headingRef}
      tabIndex={headingRef ? -1 : undefined}
      className="m-0 text-2xl leading-[30px] font-bold tracking-[-0.02em] text-balance sm:text-[32px] sm:leading-[38px] sm:tracking-[-0.025em]"
    >
      {children}
    </h1>
  );
}

/** Başlık altındaki tek açıklama cümlesi (`koro-hesap__metin`). */
export function HesapMetin({ children, role }: { children: ReactNode; role?: 'status' | 'alert' }) {
  return (
    <p role={role} className="m-0 text-base leading-6 text-muted-foreground">
      {children}
    </p>
  );
}

/** Hesap ekranlarının alt bağlantısı, örneğin "Hesabın yok mu? Hesap oluştur". */
export const hesapBaglantiClassName =
  'm-0 -mt-1! text-center text-[15px] text-muted-foreground leading-[22px] [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:font-semibold [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-3';

export function HesapBaglanti({ children }: { children: ReactNode }) {
  return <p className={hesapBaglantiClassName}>{children}</p>;
}

/** Bağlantı biçimli metin düğmesi (`koro-metin-dugme`): "Kurtarma kodu kullan", "Kodu yeniden gönder". */
export const metinDugmeClassName =
  'inline-flex min-h-11 cursor-pointer items-center rounded-full border-0 bg-transparent px-2 -ml-2 text-[15px] font-semibold text-foreground underline underline-offset-3 aria-disabled:cursor-not-allowed aria-disabled:opacity-60';

const SIMGE: Record<HesapSimgesi, LucideIcon> = {
  eposta: MailIcon,
  onay: CheckIcon,
  saat: ClockIcon,
  hata: CircleAlertIcon,
  bilgi: InfoIcon,
  dogrulama: BadgeCheckIcon,
};

export type HesapSimgesi = 'eposta' | 'onay' | 'saat' | 'hata' | 'bilgi' | 'dogrulama';

/**
 * Sade durum kartı (`koro-dogrula`): 56 px yuvarlak simge (hata tonunda açık mavi zemin + hata rengi), başlık (`h1`),
 * tek cümle ve tek tam genişlik eylem. Doğrulama, parola değişti, davet ve abonelik sonuçları.
 */
export function HesapDurumu({
  icon,
  tone,
  title,
  children,
  action,
  headingRef,
  role,
}: {
  icon: HesapSimgesi;
  tone?: 'hata';
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  /** Sonuç duyurusu (`status`): metin değişince ekran okuyucu okur; hemen okunacak sorun `alert`. */
  role?: 'status' | 'alert';
}) {
  const Icon = SIMGE[icon];
  return (
    <div className="flex flex-col items-start gap-4">
      <span
        className={cn(
          'inline-flex size-14 items-center justify-center rounded-full',
          tone === 'hata' ? 'bg-secondary text-destructive' : 'bg-secili-zemin text-primary',
        )}
      >
        <Icon aria-hidden="true" className="size-8" />
      </span>
      <HesapBaslik headingRef={headingRef}>{title}</HesapBaslik>
      {children ? <HesapMetin role={role}>{children}</HesapMetin> : null}
      {action ? <div className="flex w-full flex-col gap-3 *:w-full">{action}</div> : null}
    </div>
  );
}

/**
 * Etkinlikten gelindiğinde kartın başındaki özet (`koro-kayit-ozet`): küçük takvim yaprağı, "<etkinlik> için giriş yap"
 * ve "tarih · saat · yer".
 */
export function EtkinlikOzeti({
  startsAt,
  timeZone,
  title,
  detail,
}: {
  startsAt: string;
  timeZone: string;
  title: ReactNode;
  detail: ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 rounded-[20px] bg-secondary p-4 text-secondary-foreground">
      <TakvimYapragi date={startsAt} timeZone={timeZone} size="sm" />
      <div className="min-w-0">
        <p className="m-0 text-[17px] leading-[22px] font-bold">{title}</p>
        <p className="m-0 text-sm leading-5 text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}
