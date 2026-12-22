import { MessageCircleIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { wholePage } from '@/components/shell/whole-page';
import { appTitle } from '@/features/me/metadata';

export const generateMetadata = appTitle('messages');

/**
 * Mesajlar kutusu sayfası (WEB-111): kutu düzende; geniş ekranda sağ alan "Bir konuşma seç." (süs, ekran okuyucudan
 * gizli). Dar ekranda bu alan çizilmez (düzen gizler).
 */
async function Page() {
  const t = await getTranslations('messages');
  return (
    <div
      aria-hidden="true"
      className="flex min-h-80 flex-col items-center justify-center gap-3 rounded-koro-pano bg-muted p-8 text-muted-foreground [&_svg]:size-8"
    >
      <MessageCircleIcon />
      <p className="m-0">{t('inbox.selectConversation')}</p>
    </div>
  );
}

export default wholePage(Page);
