'use client';

import { useQuery } from '@tanstack/react-query';
import { type ComponentType, type ReactNode, useState } from 'react';

import { QueryStatus } from '@/components/actions/query-status';
import { useKeyTranslator } from '@/lib/forms/key-translator';

import { focusOnMount } from './focus';

/**
 * Açılınca inen form (WEB-213): form kitaplıkları (zod, react-hook-form) ve formun kendisi genel sayfayla değil, pencere
 * ya da bölüm ilk açıldığında gelir. İnerken durum metni (`role="status"`), inemezse hata ve "Tekrar dene"
 * (`QueryStatus`) çizilir. İnen form saklanır, sonraki açılış beklemez. Pencerenin başlığı ve odağı çağıranındır: form
 * gelince odak taşınmaz. Yalnız "Tekrar dene" düğmesi kalktığı için odak formun kabına alınır.
 *
 * `fallback`: yerinde açılan formda vazgeçme düğmesi gibi, form gelmeden de gereken öğeler.
 */
export function lazyForm<P extends object>({
  name,
  load,
  loading = 'ui.loading',
  fallback = (status) => status,
}: {
  /** Önbellek adı (uygulamada tek). */
  name: string;
  load: () => Promise<ComponentType<P>>;
  /** İnerken gösterilen metnin çeviri anahtarı. */
  loading?: string;
  fallback?: (status: ReactNode, props: P) => ReactNode;
}): ComponentType<P> {
  return function LazyForm(props: P) {
    const { tk } = useKeyTranslator();
    const [retried, setRetried] = useState(false);
    const query = useQuery({
      queryKey: ['lazy-form', name],
      queryFn: async () => {
        try {
          return { Form: await load() };
        } catch (cause) {
          // `problemMessageKey`: `TypeError` → "Sunucuya ulaşılamadı" (`fetch`'in ağ hatasıyla aynı).
          throw new TypeError(`form indirilemedi: ${name}`, { cause });
        }
      },
      staleTime: Infinity,
      gcTime: Infinity,
      // Paketleyici bir kez kendisi yeniden dener; sonrası okurun düğmesi. Bağlantı yokken de beklemeden dener.
      retry: false,
      networkMode: 'always',
    });
    const Form = query.data?.Form;
    const content = Form ? (
      <Form {...props} />
    ) : (
      fallback(
        <QueryStatus
          query={{
            ...query,
            refetch: () => {
              setRetried(true);
              return query.refetch();
            },
          }}
          loading={tk(loading)}
        />,
        props,
      )
    );
    return retried ? (
      <div tabIndex={-1} ref={focusOnMount} className="outline-none">
        {content}
      </div>
    ) : (
      content
    );
  };
}
