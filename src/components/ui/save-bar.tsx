import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/**
 * Kaydet çubuğu (07 §5.1 `SaveBar`, §4.8 ayar formu; WEB-093): yalnız kaydedilmemiş değişiklik varken görünür,
 * sayfanın altına yapışır: "Kaydedilmemiş değişiklik [Vazgeç] [Kaydet]". Kart başına kaydet düğmesi yok.
 *
 * Yalnız görünüm: kaydet düğmesi formun kendi `SubmitButton`'ıdır (mimari test: `type="submit"` yalnız `ClientForm`
 * kalıbında), çubuk `ClientForm`'un içinde durur ve `visible` formun `isDirty`'sinden gelir. Metin kibarca duyurulur.
 */
export function SaveBar({
  visible,
  message,
  children,
  className,
}: {
  visible: boolean;
  /** "Kaydedilmemiş değişiklik". */
  message: ReactNode;
  /** Eylemler: `Vazgeç` (secondary) ve kaydet. */
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="save-bar"
      hidden={!visible}
      className={cn(
        'sticky bottom-0 z-40 -mx-4 mt-6 flex flex-wrap items-center gap-2 border-t bg-card px-4 py-3 sm:mx-0 sm:rounded-xl sm:border',
        className,
      )}
    >
      <p aria-live="polite" className="mr-auto mb-0 text-sm font-semibold">
        {visible ? message : null}
      </p>
      {children}
    </div>
  );
}
