import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Boş liste/sonuç durumu: ne olmadığını söyleyen başlık, isteğe bağlı açıklama ve eylem (ör. "Etkinlik oluştur").
 * Başlık düz paragraf: sayfanın başlık düzenini bozmaz.
 */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center',
        className,
      )}
    >
      <p className="font-medium">{title}</p>
      {description ? (
        <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
