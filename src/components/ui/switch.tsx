'use client';

import { useState, type ComponentProps } from 'react';

import { cn } from '@/lib/utils';

/**
 * Anahtar (shadcn/ui `Switch` API'si; koro-design `Anahtar`; WEB-093): **hemen etkili** bir ayarı açar/kapatır
 * (`<button role="switch" aria-checked>`). Kaydet düğmesi olan formda anahtar değil onay kutusu (`Checkbox`) kullanılır.
 * Açık: mor iz + limon topuz, gecede lavanta iz + koyu topuz (`--secili-nokta`; limon orada 1,52:1 kalıyordu); kapalı: ton
 * zemin, kontrol çizgisi. Zorlanmış renklerde topuz sistem renginde kalır. Ad satırdaki metindir (`aria-labelledby`) ya da
 * `aria-label`. Radix Switch kullanılmadı: form içinde sunucuda `style` öznitelikli gizli girdi basıyor (CSP).
 */
export function Switch({
  checked: controlled,
  defaultChecked = false,
  onCheckedChange,
  onClick,
  className,
  ...props
}: Omit<ComponentProps<'button'>, 'value' | 'onChange' | 'type' | 'role'> & {
  checked?: boolean;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  const [uncontrolled, setUncontrolled] = useState(defaultChecked);
  const checked = controlled ?? uncontrolled;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-state={checked ? 'checked' : 'unchecked'}
      data-slot="switch"
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (controlled === undefined) setUncontrolled(!checked);
        onCheckedChange?.(!checked);
      }}
      className={cn(
        'group inline-flex h-8 w-13 shrink-0 cursor-pointer items-center rounded-full border-[1.5px] border-input bg-muted p-[2.5px] transition-colors motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-60 aria-checked:border-primary aria-checked:bg-primary',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="size-6 rounded-full bg-input transition-transform motion-reduce:transition-none group-aria-checked:translate-x-[19px] group-aria-checked:bg-(--secili-nokta) forced-colors:bg-[ButtonText] forced-colors:group-aria-checked:bg-[Highlight]"
      />
    </button>
  );
}
