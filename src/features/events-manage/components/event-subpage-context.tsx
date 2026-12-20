'use client';

import { useSelectedLayoutSegment } from 'next/navigation';
import type { ReactNode } from 'react';

/** Ayrıntıda özet ana başlığın altında. Diğer sekmelerde bağlamı gezinmeden önce göster. */
export function EventSubpageContext({ children }: { children: ReactNode }) {
  return useSelectedLayoutSegment() ? children : null;
}
