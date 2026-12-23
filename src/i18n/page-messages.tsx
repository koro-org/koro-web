import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';

import { AddMessages } from './add-messages';
import { type PageNamespace, pickMessages } from './client-messages';

/** Ekrana özel ad alanlarını (`PAGE_CLIENT_NAMESPACES`) düzenin metinlerine ekler; kullanan istemci bileşenini sarar. */
export async function PageMessages({
  namespaces,
  children,
}: {
  namespaces: readonly PageNamespace[];
  children: ReactNode;
}) {
  return (
    <AddMessages extra={pickMessages(await getMessages(), namespaces)}>{children}</AddMessages>
  );
}
