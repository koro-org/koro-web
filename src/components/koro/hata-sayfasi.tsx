import { CircleAlertIcon, LockIcon, WifiOffIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { KirpmaKapak } from './kirpma-kapak';

/** Hata sayfasının dört hâli (koro-design B33 `hata.html` `durum`): 404, genel hata, 403, çevrim dışı. */
export type HataTuru = 'bulunamadi' | 'hata' | 'izin' | 'cevrimdisi';

const ICONS = { hata: CircleAlertIcon, izin: LockIcon, cevrimdisi: WifiOffIcon } as const;

/**
 * 404 ve hata sayfası kutusu (koro-design S1 `koro-hata-sayfa`, WEB-107): ortalı açık mavi kutu (en çok 640 px; altta
 * boşluk yok, altbilginin 64 px üst boşluğu yeter), üstte görsel (404'te sağ ses kırpması, illüstrasyon yok;
 * diğerlerinde 40 px ikon), tek `h1`, tek cümle ve `children` (404'te arama + "Ana sayfaya dön", hatada istek
 * kimliği + "Tekrar dene"). `<main id="main">` çağıranın: `not-found.tsx`, `RouteError`. `headingRef`: hata
 * sınırında odak başlığa taşınır.
 */
export function HataSayfasi({
  kind,
  title,
  body,
  children,
  headingRef,
  className,
}: {
  kind: HataTuru;
  title: ReactNode;
  body?: ReactNode;
  children?: ReactNode;
  headingRef?: (node: HTMLHeadingElement | null) => void;
  className?: string;
}) {
  const Icon = kind === 'bulunamadi' ? null : ICONS[kind];
  return (
    <div
      data-slot="hata-sayfasi"
      data-kind={kind}
      className={cn(
        'relative mx-auto mt-8 flex max-w-160 flex-col items-center gap-4 overflow-hidden rounded-koro-kart bg-muted px-6 py-14 text-center text-foreground',
        className,
      )}
    >
      {Icon ? (
        <Icon aria-hidden="true" className="size-10 text-muted-foreground" />
      ) : (
        <KirpmaKapak
          kadraj="sag-ses"
          ratio="dikey"
          decorative
          className="mb-2 w-30 shrink-0 rounded-koro-kart"
        />
      )}
      <h1
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
        className="m-0 text-[32px] leading-[38px] font-bold tracking-[-0.03em]"
      >
        {title}
      </h1>
      {body ? (
        <p className="m-0 max-w-70 text-[15px] leading-normal text-muted-foreground">{body}</p>
      ) : null}
      {children}
    </div>
  );
}

/** Hata kutusundaki istek kimliği satırı (koro-design `koro-hata-sayfa__kimlik`): "İstek kimliği" + kod + kopyala. */
export function HataKimligi({
  label,
  value,
  action,
}: {
  label: ReactNode;
  value: string;
  action?: ReactNode;
}) {
  return (
    <p className="m-0 inline-flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
      <span>{label}</span>
      <code className="text-sm wrap-anywhere text-foreground">{value}</code>
      {action}
    </p>
  );
}
