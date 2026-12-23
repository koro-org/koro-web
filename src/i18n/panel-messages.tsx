import { NextIntlClientProvider } from 'next-intl';
import { getMessages } from 'next-intl/server';
import type { ReactNode } from 'react';

import { omitMessages, PAGE_CLIENT_NAMESPACES } from './client-messages';

/**
 * Panel düzenlerinin (`(app)`, `(org)`, `(admin)`) istemci metinleri: sözlük, ekrana özel ad alanları olmadan. Sayfalar
 * bu dosyayı içe aktarmaz (`PageMessages` bu yüzden ayrı dosyada): kök sağlayıcı sayfanın kendi betiğine bağlanır, o
 * inmezse kabuk da çalışmazdı (WEB-227; `components/shell/shell-parts.tsx`).
 */
export async function PanelMessages({ children }: { children: ReactNode }) {
  const messages = omitMessages(await getMessages(), PAGE_CLIENT_NAMESPACES);
  return <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>;
}
