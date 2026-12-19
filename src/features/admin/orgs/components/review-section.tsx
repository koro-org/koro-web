'use client';

import { ChevronDownIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/** Başvuruda ikincil bilgiler kararın altında, klavyeyle de açılabilen ayrı satırlarda. */
export function ReviewSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group/review border-t">
      <summary className="flex min-h-13 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDownIcon
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground group-open/review:rotate-180"
        />
      </summary>
      {children}
    </details>
  );
}
