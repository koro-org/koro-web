'use client';

import { type Messages, NextIntlClientProvider, useLocale, useMessages } from 'next-intl';
import { type ReactNode, useMemo } from 'react';

import { mergeMessages } from './client-messages';

/**
 * Üstteki sağlayıcının metinlerine ek (`PageMessages`). İç içe `NextIntlClientProvider` metinleri birleştirmez, yenisiyle
 * değiştirir: yalnız ek verilseydi altındaki bütün öteki metinler anahtara dönerdi.
 */
export function AddMessages({
  extra,
  children,
}: {
  extra: Partial<Messages>;
  children: ReactNode;
}) {
  const base = useMessages();
  const messages = useMemo(() => mergeMessages(base, extra), [base, extra]);
  return (
    <NextIntlClientProvider locale={useLocale()} messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
}
