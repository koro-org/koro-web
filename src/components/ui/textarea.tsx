import type { ComponentProps } from 'react';

import { cn } from '@/lib/utils';

import { fieldClasses } from './field';

/** Çok satırlı metin (shadcn/ui `Textarea`; WEB-093). Form alanında `components/forms` `TextAreaField`. */
export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldClasses.control, fieldClasses.textarea, className)}
      {...props}
    />
  );
}
