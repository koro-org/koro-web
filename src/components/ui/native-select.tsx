import { ChevronDownIcon } from 'lucide-react';
import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

import { fieldClasses } from './field';

/**
 * Seçim kutusu (shadcn/ui `NativeSelect`; koro-design `FormAlani` "seçim kutusu": yerel `<select>` + sağda ok;
 * WEB-093). Radix `Select` kullanılmadı: tetikleyicideki değeri ve form içindeki gizli `<select>`'i sunucuda `style`
 * özniteliğiyle çiziyor (CSP engeller); yerel seçim kutusu mobilde sistem seçicisini açar, formla doğrudan çalışır.
 * Aranabilir uzun liste gerekiyorsa `Popover` + `Command` (combobox). Form alanında `components/forms` `SelectField`.
 */
export function NativeSelect({ className, ...props }: ComponentProps<'select'>) {
  return (
    <div data-slot="native-select-wrapper" className="relative w-full max-w-xl">
      <select
        data-slot="native-select"
        className={cn(
          fieldClasses.control,
          'cursor-pointer appearance-none pr-11 panel:pr-9',
          className,
        )}
        {...props}
      />
      <ChevronDownIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-4 size-4.5 -translate-y-1/2 text-foreground panel:right-3 panel:size-4"
      />
    </div>
  );
}

export function NativeSelectOption(props: ComponentProps<'option'>) {
  return <option data-slot="native-select-option" {...props} />;
}

export function NativeSelectOptGroup(props: ComponentProps<'optgroup'>) {
  return <optgroup data-slot="native-select-optgroup" {...props} />;
}
