'use client';

import { useKeyTranslator } from '@/lib/forms/use-api-form';

/**
 * Go enum değerinin çevirisi (`<ad alanı>.<değer>`); sözleşmeye yeni değer gelir de çevirisi yoksa değerin kendisi
 * gösterilir (istemci bilinmeyen değeri gizlemez). Tarayıcı bileşenleri içindir.
 */
export function useEnumLabel() {
  const { tk, has } = useKeyTranslator();
  return (namespace: string, value: string) =>
    has(`${namespace}.${value}`) ? tk(`${namespace}.${value}`) : value;
}
