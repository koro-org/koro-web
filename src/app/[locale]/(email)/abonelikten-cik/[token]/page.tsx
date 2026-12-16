import { UnsubscribeView } from '@/features/unsubscribe/components/unsubscribe-view';
import { loadUnsubscribeLink } from '@/features/unsubscribe/server/load';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale } from '@/i18n/server';

type Props = { params: Promise<{ locale: string; token: string }> };

export const generateMetadata = titleMetadata('unsubscribe.title');

/**
 * Ticari e-postanın "abonelikten çık" bağlantısı (WEB-037, Q-34; koro-design B32): `<CONSENT_UNSUBSCRIBE_BASE_URL>/
 * <belirteç>`. Oturum gerekmez (korumalı önek değil); GET yan etkisizdir (posta tarayıcıları açar), çıkış yalnız
 * düğmeyle. Aynı yoldaki RFC 8058 POST'u sayfaya gelmez: proxy route handler'a verir (`features/unsubscribe/link.ts`).
 * Başlık ve hâller `UnsubscribeView`'da.
 */
export default async function Page({ params }: Props) {
  await initLocale(params);
  const { token } = await params;
  const link = await loadUnsubscribeLink(token);
  return <UnsubscribeView link={link} token={token} />;
}
