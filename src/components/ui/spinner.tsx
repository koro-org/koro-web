import { cn } from '@/lib/utils';

import { UcSes } from './uc-ses';

/**
 * Yükleniyor göstergesi: küçük canlı üç ses + metin (07 Ç-11: dönen tekerlek yok; WEB-093). Üç ses süs
 * (`aria-hidden`); metin ekran okuyucuya `role="status"` ile söylenir. Hareket azaltma tercihinde durur. Sayfa
 * ölçeğinde içerik yüklenirken `Skeleton` tercih edilir.
 */
export function Spinner({ label, className }: { label: string; className?: string }) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 text-sm', className)}>
      <UcSes animated size="xs" />
      <span>{label}</span>
    </span>
  );
}
