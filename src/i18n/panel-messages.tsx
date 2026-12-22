import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';

import { AddMessages } from './add-messages';
import {
  omitMessages,
  PAGE_CLIENT_NAMESPACES,
  type PageNamespace,
  pickMessages,
} from './client-messages';

/** Panel düzenlerinin (`(app)`, `(org)`, `(admin)`) istemci metinleri: sözlük, ekrana özel ad alanları olmadan. */
export async function PanelMessages({ children }: { children: ReactNode }) {
  const messages = omitMessages(await getMessages(), PAGE_CLIENT_NAMESPACES);
  return <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>;
}

/** Ekrana özel ad alanını (`PAGE_CLIENT_NAMESPACES`) düzenin metinlerine ekler; kullanan istemci bileşenini sarar. */
export async function PageMessages({
  namespace,
  children,
}: {
  namespace: PageNamespace;
  children: ReactNode;
}) {
  return (
    <AddMessages extra={pickMessages(await getMessages(), [namespace])}>{children}</AddMessages>
  );
}
