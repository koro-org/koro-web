'use client';

import { useEffect, useRef, type ComponentProps, type Ref } from 'react';

import { cn } from '@/lib/utils';

/**
 * Onay kutusu (shadcn/ui `Checkbox` adı; WEB-093). koro-design `FormAlani`: yerel girdi, `accent-color: mor`, 22px.
 * Radix Checkbox kullanılmadı: form içinde sunucuda `style` öznitelikli gizli girdi basıyor (CSP engeller) ve
 * react-hook-form yerel girdiyle doğrudan çalışır. Etiketli satır için `components/forms` `CheckboxField`.
 *
 * `indeterminate`: tablo başlığındaki "tümünü seç" kutusunun kısmi hâli (DOM özelliği; ekran okuyucuya "kısmen
 * seçili" olarak yerel girdi söyler, `aria-checked` verilmez).
 */
export function Checkbox({
  className,
  indeterminate = false,
  ref,
  ...props
}: Omit<ComponentProps<'input'>, 'type'> & { indeterminate?: boolean }) {
  const inner = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    if (inner.current) inner.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      type="checkbox"
      data-slot="checkbox"
      ref={mergeRefs(inner, ref)}
      className={cn(
        'size-5.5 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-60',
        className,
      )}
      {...props}
    />
  );
}

function mergeRefs<T>(
  inner: { current: T | null },
  outer: Ref<T> | undefined,
): (node: T | null) => void {
  return (node) => {
    inner.current = node;
    if (typeof outer === 'function') outer(node);
    else if (outer) outer.current = node;
  };
}
