'use client';

import { useEffect, useState } from 'react';

/**
 * Taşıyıcı kimlik bilgisi dönen tarayıcı okuması (bilet QR yükü …): Orval'ın **ham** fonksiyonu çağrılır, yanıt yalnız
 * bileşenin durumunda (bellek) kalır; TanStack sorgu önbelleğine girmez, bileşen sökülünce silinir (WEB-004 sır
 * kuralı, `features/security/secrets.test.ts`). `QueryStatus` ile uyumlu durum döner. `key` değişince yeniden okur.
 */
type State<T> =
  | { status: 'pending'; data?: undefined; error?: undefined }
  | { status: 'error'; data?: undefined; error: unknown }
  | { status: 'success'; data: T; error?: undefined };

const PENDING = { status: 'pending' } as const;

export function useEphemeralRead<T>(key: string, read: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<State<T>>(PENDING);
  const [attempt, setAttempt] = useState({ key, n: 0 });
  if (attempt.key !== key) {
    // Başka kayıt: eski değer bir an bile çizilmesin (React'in "önceki prop'a göre durum" kalıbı).
    setAttempt({ key, n: 0 });
    setState(PENDING);
  }

  useEffect(() => {
    const controller = new AbortController();
    read(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: 'success', data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', error });
      },
    );
    return () => controller.abort();
    // `read` her render'da yeni olabilir; yeniden okuma yalnız anahtar ya da "Tekrar dene" ile.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  return {
    data: state.data,
    error: state.error,
    isPending: state.status === 'pending',
    isError: state.status === 'error',
    refetch: () => {
      setState(PENDING);
      setAttempt((a) => ({ ...a, n: a.n + 1 }));
    },
    /** Eylem yanıtıyla (ör. yeni bilet) değeri yerinde değiştirir. */
    replace: (data: T) => setState({ status: 'success', data }),
  };
}
