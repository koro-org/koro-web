import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { UcSes } from './uc-ses';

/**
 * Boş liste/sonuç durumu: ne olmadığını söyleyen başlık, isteğe bağlı açıklama ve eylem (ör. "Etkinlik oluştur").
 * Başlık düz paragraf: sayfanın başlık düzenini bozmaz. koro-design `BosDurum`: başlık nokta ile biter, tek sonraki
 * adım; kullanıcı henüz başlamadıysa `kind="start"` kesik çizgili üç ses gösterir (görsel süstür). Hata için
 * kullanılmaz (`toast.error` / `Notice`).
 */
export function EmptyState({
  title,
  description,
  action,
  kind,
  className,
}: {
  title: ReactNode;
  kind?: 'start';
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2 rounded-koro-kart border-[1.5px] border-dashed px-4 py-10 text-center panel:rounded-lg panel:py-8',
        className,
      )}
    >
      {kind === 'start' ? <UcSes empty size="sm" className="mb-2" /> : null}
      <p className="font-medium">{title}</p>
      {description ? (
        <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
