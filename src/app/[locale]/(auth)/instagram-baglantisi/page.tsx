import type { Metadata } from 'next';

import { InstagramReturnView } from '@/features/instagram/components/instagram-return';
import { titleMetadata } from '@/i18n/metadata';
import { initLocale, type LocaleParams } from '@/i18n/server';

const title = titleMetadata('instagram.return.title');

/** `referrer`: başlığı (`INSTAGRAM_HEADER_RULES`) bir vekil değiştirse de sayfadan çıkan istek adres taşımaz. */
export async function generateMetadata(props: LocaleParams): Promise<Metadata> {
  return { ...(await title(props)), referrer: 'no-referrer' };
}

/**
 * Instagram onayından dönüş (WEB-152; Go `INGEST_INSTAGRAM_REDIRECT_URL`). Korumalı önek değildir: iyimser giriş
 * yönlendirmesi kodu `?next=`'e taşırdı; oturumu Go denetler. Sunucu kodu görmez, hâller `InstagramReturnView`'da.
 */
export default async function Page({ params }: LocaleParams) {
  await initLocale(params);
  return <InstagramReturnView />;
}
