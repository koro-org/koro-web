'use client';

import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { cn } from '@/lib/utils';

/**
 * "Hakkında" metni en çok 6 satır (07 §4.2; gövde 26 px satır → 156 px), taşarsa altında "Devamını oku". Yükseklik
 * sınıfla verilir (satır içi stil yok, CSP). Düğme yalnız metin gerçekten taşıyorsa görünür; JS yoksa sınır
 * uygulanmaz (metin tam görünür, sınıf yalnız hidrasyondan sonra eklenir).
 */
export function ReadMore({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const [state, setState] = useState<'full' | 'clamped' | 'open'>('full');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // 6 satırdan uzunsa kısalt (ölçüm sınıfsız hâlde).
    if (el.scrollHeight > 160) setState('clamped');
  }, []);

  return (
    <>
      <div
        id={id}
        ref={ref}
        className={cn(state === 'clamped' && 'max-h-39 overflow-hidden mask-b-from-60%')}
      >
        {children}
      </div>
      {state === 'clamped' ? (
        <button
          type="button"
          aria-expanded="false"
          aria-controls={id}
          onClick={() => setState('open')}
          className="mt-2 font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {label}
        </button>
      ) : null}
    </>
  );
}
