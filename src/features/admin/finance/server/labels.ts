import 'server-only';

import { getTranslations } from 'next-intl/server';

/**
 * Sunucu bileşenlerinde Go enum değerinin çevirisi (`<ad alanı>.<değer>`; istemcideki `useEnumLabel`'in eşi):
 * sözleşmeye yeni değer gelir de çevirisi yoksa değerin kendisi gösterilir.
 */
export async function getEnumLabel() {
  const t = await getTranslations();
  return (namespace: string, value: string) => {
    const key = `${namespace}.${value}`;
    return t.has(key as never) ? t(key as never) : value;
  };
}
