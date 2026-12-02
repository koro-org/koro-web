import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

import { fieldClasses } from './field';

/** Etiket (shadcn/ui `Label`; WEB-093). `htmlFor` ile girdiye bağlanır; etiketin tamamı tıklanır. */
export function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label data-slot="label" className={cn(fieldClasses.label, className)} {...props} />;
}
