import {
  CircleAlertIcon,
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** Durum kartının tonu (koro-design S1 `koro-durum-karti--*`); renk tek başına anlam taşımaz: başlık sözcüktür. */
export type DurumKartiTonu = 'bilgi' | 'hata' | 'uyari' | 'basari';

const TONES: Record<DurumKartiTonu, { box: string; icon: string; Icon: LucideIcon }> = {
  bilgi: { box: 'bg-muted', icon: 'text-primary', Icon: InfoIcon },
  hata: { box: 'bg-muted', icon: 'text-destructive', Icon: CircleAlertIcon },
  uyari: {
    box: 'bg-warning text-warning-foreground',
    icon: 'text-warning-foreground',
    Icon: TriangleAlertIcon,
  },
  basari: {
    box: 'bg-card ring-[1.5px] ring-success ring-inset',
    icon: 'text-success',
    Icon: CircleCheckIcon,
  },
};

/**
 * Durum kartı (koro-design S1 `koro-durum-karti`, WEB-107): sayfa içinde kalıcı durum bildirimi — kayıt onay
 * bekliyor, doğrulama gerekli, işlem tamam. Solda 24 px ikon (`icon` ile değişir), sağda başlık (18 px, 700) ve
 * isteğe bağlı metin ve eylemler (`children`). Zemin tona göre: bilgi/hata açık mavi, uyarı sarı zemin, başarı
 * çerçeveli kart. Kısa geri bildirim için toast; sayfa yüklenemedi için `BosDurum kind="error"`.
 * Duyurulması gerekiyorsa (`role="status"`/`"alert"`) rolü çağıran verir.
 */
export function DurumKarti({
  tone = 'bilgi',
  title,
  children,
  icon,
  role,
  className,
}: {
  tone?: DurumKartiTonu;
  title: ReactNode;
  children?: ReactNode;
  /** Tonun varsayılan ikonunun yerine (ör. bilet, saat). */
  icon?: LucideIcon;
  role?: 'status' | 'alert';
  className?: string;
}) {
  const t = TONES[tone];
  const Icon = icon ?? t.Icon;
  return (
    <div
      data-slot="durum-karti"
      data-tone={tone}
      role={role}
      className={cn('flex items-start gap-4 rounded-lg p-5 text-foreground', t.box, className)}
    >
      <Icon aria-hidden="true" className={cn('size-6 shrink-0', t.icon)} />
      <div className="min-w-0 flex-1">
        <p className="m-0 text-lg leading-6 font-bold tracking-[-0.01em]">{title}</p>
        {children ? (
          <div className="mt-1 text-base leading-6 text-muted-foreground [&>p]:m-0">{children}</div>
        ) : null}
      </div>
    </div>
  );
}
